require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { GoogleGenAI } = require('@google/genai');
const Jimp = require('jimp');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('./database');

const app = express();
const port = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'your_super_secret_key_change_in_prod';

const ai = process.env.GEMINI_API_KEY ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }) : null;

app.use(cors());
app.use(express.json());

// Log all requests for debugging
app.use((req, res, next) => {
    console.log(`[HTTP] ${req.method} ${req.url}`);
    next();
});

// --- File Upload Setup ---
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir);
app.use('/uploads', express.static(uploadDir));

// --- Frontend Static Files Setup ---
// Serve the frontend directory so http://localhost:3000 loads the UI
app.use(express.static(path.join(__dirname, '../frontend of mini')));

const storage = multer.memoryStorage();
const upload = multer({ storage });

// --- JWT Middleware ---
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Unauthorized' });
    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.status(403).json({ error: 'Forbidden' });
        req.user = user;
        next();
    });
};

// ============================================================
//  SKIN TONE ANALYSIS ENGINE (Image Preprocessing with Jimp)
// ============================================================

/** Convert RGB [0-255] to HSV [H:0-360, S:0-1, V:0-1] */
function rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;
    let h = 0, s = 0, v = max;

    if (delta !== 0) {
        s = delta / max;
        if (max === r) h = ((g - b) / delta) % 6;
        else if (max === g) h = (b - r) / delta + 2;
        else h = (r - g) / delta + 4;
        h = Math.round(h * 60);
        if (h < 0) h += 360;
    }
    return { h, s, v };
}

/**
 * Determines if a pixel is likely a skin pixel using combined
 * RGB rule and HSV range check.
 * References: Kovac et al. (2003) & HSV skin segmentation.
 */
function isSkinPixel(r, g, b) {
    // RGB skin rule (works well under normalized lighting)
    const rgbSkin =
        r > 95 && g > 40 && b > 20 &&
        Math.max(r, g, b) - Math.min(r, g, b) > 15 &&
        Math.abs(r - g) > 15 &&
        r > g && r > b;

    // HSV skin range
    const { h, s, v } = rgbToHsv(r, g, b);
    const hsvSkin = h >= 0 && h <= 50 && s >= 0.20 && s <= 0.75 && v >= 0.35;

    return rgbSkin && hsvSkin;
}

/**
 * Brightness-normalize a channel value relative to the image mean brightness.
 * This compensates for over/under-exposed photos.
 */
function normalizeBrightness(value, meanV) {
    const targetV = 0.55; // target normalized brightness
    if (meanV === 0) return value;
    return Math.min(255, Math.round(value * (targetV / meanV)));
}

/**
 * Core undertone determination from averaged skin-pixel statistics.
 * Uses relative channel differences and HSV hue to classify undertone.
 */
function determineUndertone(avgR, avgG, avgB, avgH, avgS) {
    // Normalize differences by overall brightness to handle varying lighting and skin depths
    const brightness = (avgR + avgG + avgB) / 3;
    
    // Prevent division by zero
    if (brightness === 0) return 'NEUTRAL';

    // Ratios relative to brightness
    const warmRatio = (avgR - avgB) / brightness;
    const greenRatio = (avgG - (avgR + avgB) / 2) / brightness;
    const pinkRatio = (avgR - avgG) / brightness;

    console.log(`[SkinAnalysis] avgRGB=(${Math.round(avgR)},${Math.round(avgG)},${Math.round(avgB)}) avgH=${Math.round(avgH)} avgS=${avgS.toFixed(2)}`);
    console.log(`[SkinAnalysis] warmRatio=${warmRatio.toFixed(3)} greenRatio=${greenRatio.toFixed(3)} pinkRatio=${pinkRatio.toFixed(3)}`);

    // --- Dynamic Classification Rules ---
    // OLIVE: significant green tint relative to red/blue
    if (greenRatio > 0.02 && avgH >= 20 && avgH <= 50) {
        return 'OLIVE';
    }
    
    // WARM: Strong red/yellow presence, hue is more golden/peachy
    if (warmRatio > 0.28 && avgH >= 15 && avgH <= 40) {
        return 'WARM';
    }
    
    // COOL: Stronger pink/blue, lower warm ratio, hue leans reddish/pink
    if (warmRatio < 0.22 || avgH < 12) {
        return 'COOL';
    }
    
    // Edge case for deep skin where warmRatio might be moderate but hue is clearly warm
    if (brightness < 100 && avgH >= 15 && avgH <= 35 && warmRatio > 0.20) {
        return 'WARM';
    }

    // NEUTRAL: Balanced
    return 'NEUTRAL';
}

/** Curated, clinically-informed palettes per undertone */
const UNDERTONE_PALETTES = {
    WARM: [
        { hex: '#C17A39', name: 'Warm Camel' },
        { hex: '#E2A96F', name: 'Peach Blush' },
        { hex: '#DAA520', name: 'Goldenrod' },
        { hex: '#8B6914', name: 'Bronze' },
        { hex: '#D4845A', name: 'Burnt Sienna' },
        { hex: '#6B8E23', name: 'Olive Drab' },
        { hex: '#CD853F', name: 'Peru Tan' },
        { hex: '#A0522D', name: 'Sienna' },
    ],
    COOL: [
        { hex: '#5B7FD4', name: 'Periwinkle Blue' },
        { hex: '#A37BC4', name: 'Soft Lavender' },
        { hex: '#C06080', name: 'Rose Berry' },
        { hex: '#4A9B8E', name: 'Teal Mint' },
        { hex: '#7C6FA0', name: 'Dusty Purple' },
        { hex: '#3A7BD5', name: 'Sapphire' },
        { hex: '#B05070', name: 'Berry Rose' },
        { hex: '#5A8FA3', name: 'Steel Blue' },
    ],
    NEUTRAL: [
        { hex: '#7D9BB5', name: 'Slate Blue' },
        { hex: '#BC8F8F', name: 'Rosy Brown' },
        { hex: '#8B7355', name: 'Warm Taupe' },
        { hex: '#6E9E75', name: 'Sage Green' },
        { hex: '#9D7BB0', name: 'Mauve' },
        { hex: '#D2834A', name: 'Terra Cotta' },
        { hex: '#6A9BAD', name: 'Dusty Teal' },
        { hex: '#B07D6A', name: 'Clay Rose' },
    ],
    OLIVE: [
        { hex: '#556B2F', name: 'Dark Olive' },
        { hex: '#CC7722', name: 'Ochre' },
        { hex: '#8B0000', name: 'Deep Burgundy' },
        { hex: '#4B6043', name: 'Forest Green' },
        { hex: '#B8860B', name: 'Dark Goldenrod' },
        { hex: '#6B3A2A', name: 'Brick Red' },
        { hex: '#4B5320', name: 'Army Green' },
        { hex: '#9B6B3A', name: 'Warm Umber' },
    ]
};

const UNDERTONE_DESCRIPTIONS = {
    WARM: 'Your skin has warm golden or peachy undertones — earthy tones, warm browns, oranges, and olive greens will complement you beautifully.',
    COOL: 'Your skin has cool pink, red, or bluish undertones — jewel tones like sapphire, emerald, and plum will make your complexion glow.',
    NEUTRAL: 'Your skin has balanced neutral undertones — you have the flexibility to wear both warm and cool colors with ease.',
    OLIVE: 'Your skin has olive undertones with a subtle green-yellow warmth — rich earth tones, deep burgundies, and forest greens work exceptionally well for you.'
};

/**
 * Main image analysis function.
 * Steps: resize → scan pixels → skin filter → brightness normalize →
 *        dominant color extraction → HSV analysis → undertone classification
 */
async function analyzeImageLocally(imageInput) {
    console.log('[SkinAnalysis] Starting local image preprocessing...');

    const image = await Jimp.read(imageInput);

    // Step 1: Resize for performance (keep aspect ratio, max 300px wide)
    image.resize(300, Jimp.AUTO);

    const { width, height } = image.bitmap;
    console.log(`[SkinAnalysis] Resized image to ${width}x${height}`);

    // Step 2: Focus on center 60% of image (rough face region isolation)
    const xStart = Math.floor(width * 0.20);
    const xEnd   = Math.floor(width * 0.80);
    const yStart = Math.floor(height * 0.10);
    const yEnd   = Math.floor(height * 0.90);

    let skinPixels = [];
    let totalV = 0;
    let totalPixels = 0;

    // Step 3: First pass — collect brightness info across full image
    image.scan(0, 0, width, height, function(x, y, idx) {
        const r = this.bitmap.data[idx];
        const g = this.bitmap.data[idx + 1];
        const b = this.bitmap.data[idx + 2];
        const { v } = rgbToHsv(r, g, b);
        totalV += v;
        totalPixels++;
    });

    const meanV = totalV / totalPixels; // mean brightness
    console.log(`[SkinAnalysis] Mean brightness (V): ${meanV.toFixed(3)}`);

    // Step 4: Second pass — collect skin pixels from face region with brightness normalization
    image.scan(xStart, yStart, xEnd - xStart, yEnd - yStart, function(x, y, idx) {
        let r = this.bitmap.data[idx];
        let g = this.bitmap.data[idx + 1];
        let b = this.bitmap.data[idx + 2];

        // Apply brightness normalization to reduce camera exposure bias
        r = normalizeBrightness(r, meanV);
        g = normalizeBrightness(g, meanV);
        b = normalizeBrightness(b, meanV);

        if (isSkinPixel(r, g, b)) {
            const { h, s, v } = rgbToHsv(r, g, b);
            skinPixels.push({ r, g, b, h, s, v });
        }
    });

    console.log(`[SkinAnalysis] Skin pixels found: ${skinPixels.length}`);

    if (skinPixels.length < 50) {
        console.warn('[SkinAnalysis] Too few skin pixels — likely no clear face detected.');
        return null;
    }

    // Step 5: Dominant color extraction — trim outliers (top/bottom 10%)
    skinPixels.sort((a, b) => a.v - b.v);
    const trimCount = Math.floor(skinPixels.length * 0.10);
    const trimmed = skinPixels.slice(trimCount, skinPixels.length - trimCount);

    const count = trimmed.length;
    const avgR = trimmed.reduce((s, p) => s + p.r, 0) / count;
    const avgG = trimmed.reduce((s, p) => s + p.g, 0) / count;
    const avgB = trimmed.reduce((s, p) => s + p.b, 0) / count;
    const avgH = trimmed.reduce((s, p) => s + p.h, 0) / count;
    const avgS = trimmed.reduce((s, p) => s + p.s, 0) / count;

    // Step 6: Determine undertone
    const undertone = determineUndertone(avgR, avgG, avgB, avgH, avgS);
    console.log(`[SkinAnalysis] Detected undertone: ${undertone}`);

    const resizedBuffer = await image.getBufferAsync(Jimp.MIME_JPEG);

    return { undertone, avgR, avgG, avgB, avgH, avgS, resizedBuffer };
}

// ============================================================
//  AUTH ENDPOINTS
// ============================================================

app.post('/api/register', async (req, res) => {
    const { name, email, password } = req.body;
    if (!name || !email || !password)
        return res.status(400).json({ error: 'Name, email, and password are required' });

    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        const stmt = db.prepare("INSERT INTO users (name, email, password) VALUES (?, ?, ?)");
        stmt.run([name, email, hashedPassword], function(err) {
            if (err) {
                if (err.message.includes('UNIQUE constraint failed'))
                    return res.status(400).json({ error: 'Email already exists' });
                return res.status(500).json({ error: 'Database error' });
            }
            res.json({ status: 'success', userId: this.lastID });
        });
        stmt.finalize();
    } catch (error) {
        res.status(500).json({ error: 'Server error' });
    }
});

app.post('/api/login', (req, res) => {
    const { email, password } = req.body;
    if (!email || !password)
        return res.status(400).json({ error: 'Email and password are required' });

    db.get("SELECT * FROM users WHERE email = ?", [email], async (err, user) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (!user) return res.status(400).json({ error: 'Invalid email or password' });

        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) return res.status(400).json({ error: 'Invalid email or password' });

        const token = jwt.sign({ id: user.id, name: user.name }, JWT_SECRET, { expiresIn: '24h' });
        res.json({ status: 'success', token, user: { name: user.name, email: user.email } });
    });
});

// ============================================================
//  MAIN ANALYSIS ENDPOINT
// ============================================================

app.post('/api/analyze', authenticateToken, upload.single('image'), async (req, res) => {
    console.log('\n=== New Analysis Request ===');
    if (!req.file) return res.status(400).json({ error: 'No image uploaded.' });
    console.log('File:', req.file.originalname);

    let aiResults = null;

    // ---- Step A: Local image preprocessing (always runs) ----
    let localAnalysis = null;
    try {
        localAnalysis = await analyzeImageLocally(req.file.buffer);
    } catch (err) {
        console.error('[SkinAnalysis] Local analysis error:', err.message);
    }

    let dataUri = '';
    if (localAnalysis && localAnalysis.resizedBuffer) {
        dataUri = `data:image/jpeg;base64,${localAnalysis.resizedBuffer.toString('base64')}`;
    } else {
        dataUri = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
    }

    // ---- Step B: Try Gemini API for richer description ----
    const hasValidKey = process.env.GEMINI_API_KEY &&
                        process.env.GEMINI_API_KEY.startsWith('AIza');

    if (hasValidKey && ai) {
        try {
            console.log('[Gemini] Calling API with preprocessed context...');
            const base64Image = req.file.buffer.toString('base64');
            const mediaType = req.file.mimetype;

            // Include local preprocessing results in the prompt for better accuracy
            const preprocessContext = localAnalysis
                ? `Image preprocessing results: avg skin RGB=(${Math.round(localAnalysis.avgR)},${Math.round(localAnalysis.avgG)},${Math.round(localAnalysis.avgB)}), avg hue=${Math.round(localAnalysis.avgH)}°, saturation=${localAnalysis.avgS.toFixed(2)}. Local algorithm suggests: ${localAnalysis.undertone} undertone.`
                : 'Local preprocessing could not isolate skin region clearly.';

            const promptText = `Analyze this person's skin undertone and recommend a color palette.

Context from image preprocessing (brightness normalization + HSV analysis applied):
${preprocessContext}

Undertone definitions:
- WARM: golden, peachy, yellowish hues — veins appear greenish
- COOL: pink, red, bluish hues — veins appear bluish/purple  
- NEUTRAL: mix of warm and cool, balanced
- OLIVE: green-yellow warmth, medium-to-deep skin with greenish cast

Respond in this EXACT JSON format (no markdown, no extra text):
{
    "status": "success",
    "undertone": "WARM" | "COOL" | "NEUTRAL" | "OLIVE",
    "confidence": "HIGH" | "MEDIUM" | "LOW",
    "description": "2-3 sentence explanation of detected undertone and why these colors suit them.",
    "recommendedPalette": [
        { "hex": "#RRGGBB", "name": "Color Name" },
        { "hex": "#RRGGBB", "name": "Color Name" },
        { "hex": "#RRGGBB", "name": "Color Name" },
        { "hex": "#RRGGBB", "name": "Color Name" },
        { "hex": "#RRGGBB", "name": "Color Name" },
        { "hex": "#RRGGBB", "name": "Color Name" }
    ],
    "occasionPalettes": {
        "casual": [ { "hex": "#RRGGBB", "name": "Color Name" }, { "hex": "#RRGGBB", "name": "Color Name" } ],
        "formal": [ { "hex": "#RRGGBB", "name": "Color Name" }, { "hex": "#RRGGBB", "name": "Color Name" } ],
        "party": [ { "hex": "#RRGGBB", "name": "Color Name" }, { "hex": "#RRGGBB", "name": "Color Name" } ],
        "traditional": [ { "hex": "#RRGGBB", "name": "Color Name" }, { "hex": "#RRGGBB", "name": "Color Name" } ]
    }
}`;

            const response = await ai.models.generateContent({
                model: "gemini-2.5-flash",
                contents: [
                    promptText,
                    {
                        inlineData: {
                            data: base64Image,
                            mimeType: mediaType
                        }
                    }
                ],
                config: {
                    systemInstruction: "You are a professional color analyst and personal stylist. Analyze skin undertones with precision. Output ONLY valid JSON, no markdown, no extra text.",
                    responseMimeType: "application/json"
                }
            });

            const raw = response.text().trim();
            console.log('[Gemini] Raw response:', raw);
            aiResults = JSON.parse(raw);
            console.log('[Gemini] Parsed successfully. Undertone:', aiResults.undertone);

        } catch (apiError) {
            console.error('[Gemini] API failed:', apiError.message);
        }
    } else {
        console.log('[Gemini] Skipping — no valid Gemini API key (key must start with AIza)');
    }

    // ---- Step C: Build final result (local analysis fallback) ----
    if (!aiResults) {
        const analysis = localAnalysis || { undertone: 'NEUTRAL' };
        const undertone = analysis.undertone;
        const palette = UNDERTONE_PALETTES[undertone] || UNDERTONE_PALETTES['NEUTRAL'];

        // Pick 6 colors from palette
        const recommendedPalette = palette.slice(0, 6).map(c => ({ hex: c.hex, name: c.name }));

        // Occasion Palettes
        const occasionPalettes = {
            casual: [palette[0], palette[1]],
            formal: [palette[6], palette[7]],
            party: [palette[2], palette[3]],
            traditional: [palette[4], palette[5]]
        };

        aiResults = {
            status: 'success',
            undertone,
            confidence: localAnalysis ? 'MEDIUM' : 'LOW',
            description: UNDERTONE_DESCRIPTIONS[undertone],
            recommendedPalette,
            occasionPalettes,
            source: 'local_analysis'
        };

        console.log(`[Fallback] Using local analysis result — undertone: ${undertone}`);
    }

    // ---- Step D: Save to database ----
    const stmt = db.prepare(
        "INSERT INTO analyses (user_id, image_filename, undertone, description, recommended_palette) VALUES (?, ?, ?, ?, ?)"
    );
    stmt.run(
        [req.user.id, dataUri, aiResults.undertone, aiResults.description, JSON.stringify(aiResults.recommendedPalette)],
        function(err) {
            if (err) console.error('[DB] Error saving analysis:', err);
            console.log('=== Analysis Complete ===\n');
            res.json(aiResults);
        }
    );
    stmt.finalize();
});

// ============================================================
//  HISTORY ENDPOINT
// ============================================================

app.get('/api/history', authenticateToken, (req, res) => {
    db.all("SELECT * FROM analyses WHERE user_id = ? ORDER BY created_at DESC", [req.user.id], (err, rows) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        const history = rows.map(row => ({
            ...row,
            recommended_palette: row.recommended_palette ? JSON.parse(row.recommended_palette) : []
        }));
        res.json({ status: 'success', history });
    });
});

app.delete('/api/history', authenticateToken, (req, res) => {
    db.run("DELETE FROM analyses WHERE user_id = ?", [req.user.id], function(err) {
        if (err) return res.status(500).json({ error: 'Database error' });
        res.json({ status: 'success', deleted_count: this.changes });
    });
});

app.delete('/api/history/:id', authenticateToken, (req, res) => {
    const id = req.params.id;
    db.run("DELETE FROM analyses WHERE id = ? AND user_id = ?", [id, req.user.id], function(err) {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (this.changes === 0) return res.status(404).json({ error: 'Not found or unauthorized' });
        res.json({ status: 'success' });
    });
});

// ============================================================
//  START SERVER
// ============================================================

app.listen(port, () => {
    console.log(`\n✅ Color AI Backend running on http://localhost:${port}`);
    console.log(`🔑 Gemini API Key: ${process.env.GEMINI_API_KEY?.startsWith('AIza') ? 'Valid ✓' : 'Not set / Invalid (using local analysis)'}`);
    console.log(`🧠 Skin analysis mode: Local preprocessing (Jimp) + optional Gemini AI enhancement\n`);
});

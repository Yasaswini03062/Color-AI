const fs = require('fs');
const https = require('https');

const scriptPath = '../frontend of mini/script.js';
const code = fs.readFileSync(scriptPath, 'utf8');

const regex = /unsplash\.com\/photo-([A-Za-z0-9\-]+)/g;
const matches = [...code.matchAll(regex)];

const uniqueIds = [...new Set(matches.map(m => m[1]))];

let pending = uniqueIds.length;
const results = {};

uniqueIds.forEach(id => {
    https.get(`https://images.unsplash.com/photo-${id}?w=200&auto=format&fit=crop&q=60`, (res) => {
        results[id] = res.statusCode;
        checkDone();
    }).on('error', (e) => {
        results[id] = 'Error';
        checkDone();
    });
});

function checkDone() {
    pending--;
    if (pending === 0) {
        for (const [id, status] of Object.entries(results)) {
            if (status !== 200) {
                console.log(`BROKEN: ${id} - ${status}`);
            }
        }
        console.log('Done testing all URLs.');
    }
}

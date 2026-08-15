const https = require('https');

function fetchIds(query) {
    const url = `https://unsplash.com/s/photos/${encodeURIComponent(query)}`;
    https.get(url, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
            const regex = /unsplash\.com\/photos\/[a-zA-Z0-9\-]+-([A-Za-z0-9]{11})/g;
            const matches = [...data.matchAll(regex)];
            const ids = [...new Set(matches.map(m => m[1]))];
            console.log(`--- ${query} ---`);
            console.log(ids.slice(0, 5).join('\n'));
        });
    }).on('error', console.error);
}

fetchIds('formal-dress-women');
fetchIds('traditional-dress-women');
fetchIds('sweater-women');

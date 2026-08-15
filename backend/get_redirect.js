const https = require('https');

function getRedirectUrl(query) {
    https.get(`https://source.unsplash.com/200x300/?${query}`, (res) => {
        if (res.statusCode === 301 || res.statusCode === 302) {
            console.log(`[${query}] -> ${res.headers.location}`);
        } else {
            console.log(`[${query}] failed: ${res.statusCode}`);
        }
    }).on('error', console.error);
}

getRedirectUrl('formal,dress,woman');
getRedirectUrl('traditional,dress,woman');
getRedirectUrl('traditional,clothing,indian');
getRedirectUrl('sweater,woman');
getRedirectUrl('winter,coat,woman');
getRedirectUrl('party,dress,woman');
getRedirectUrl('casual,outfit,woman');

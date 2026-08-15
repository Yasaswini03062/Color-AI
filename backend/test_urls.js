const https = require('https');

const ids = [
    '1593032465175-481ac7f401a0', // suit
    '1507679799987-c73779587ccf', // business
    '1585487000160-6ebcfceb0d03', // formal woman
    '1610030469983-98e550d61dc9', // traditional?
    '1550614000-4b95d464f1bc', // traditional?
    '1614252339460-e1f1bb824f9f',
    '1583391733958-d25e6192d3e4',
    '1595777457583-95e059d581b8',
    '1515886657613-9f3515b0c78f' // casual (known working)
];

ids.forEach(id => {
    https.get(`https://images.unsplash.com/photo-${id}?w=200&auto=format&fit=crop&q=60`, (res) => {
        console.log(`${id}: ${res.statusCode}`);
    }).on('error', (e) => {
        console.error(`${id}: Error`);
    });
});

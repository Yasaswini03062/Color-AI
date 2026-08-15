const fs = require('fs');
const fetch = require('node-fetch'); // wait, backend has no node-fetch? we can use axios or native fetch if Node 18+

async function test() {
    try {
        // 1. register
        const res1 = await fetch('http://localhost:3000/api/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: 'Test', email: 'test' + Date.now() + '@test.com', password: 'test' })
        });
        const data1 = await res1.json();
        console.log('Register:', data1);

        // 2. login
        const res2 = await fetch('http://localhost:3000/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: data1.userId ? `test${Date.now()}@test.com` : 'test@test.com', password: 'test' }) // wait, we have email in memory
        });
        // let's just rewrite login using the actual email
    } catch(e) {
        console.error(e);
    }
}
test();

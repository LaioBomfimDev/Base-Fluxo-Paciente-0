const Database = require('better-sqlite3');
const path = require('path');
const crypto = require('crypto');

const dbPath = path.join(__dirname, 'fluxo_paciente.db');
const db = new Database(dbPath);

console.log('Checking users in DB:', dbPath);

try {
    const users = db.prepare('SELECT id, username, role, senha FROM usuarios').all();
    console.log(`Found ${users.length} users:`);
    users.forEach(u => {
        console.log(`- ${u.username} [${u.role}] (Hash: ${u.senha.substring(0, 10)}...)`);
    });

    if (users.length === 0) {
        console.log('❌ No users found! Seeding failed.');
    } else {
        console.log('✅ Users found.');
    }
} catch (err) {
    console.error('Error reading users:', err.message);
}

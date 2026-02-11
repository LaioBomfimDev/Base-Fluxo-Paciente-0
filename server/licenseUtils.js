const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// Chave secreta fixa para criptografia da licença (em produção, idealmente via variávei de ambiente)
// 32 bytes para AES-256
const SECRET_KEY = crypto.scryptSync('fluxo-paciente-secret-salt', 'salt', 32);
const LICENSE_FILE = path.join(__dirname, '..', 'license.key');

/**
 * Criptografa um objeto JSON em uma string.
 */
function encrypt(data) {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-cbc', SECRET_KEY, iv);
    let encrypted = cipher.update(JSON.stringify(data), 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return iv.toString('hex') + ':' + encrypted;
}

/**
 * Descriptografa uma string em um objeto JSON.
 */
function decrypt(text) {
    const parts = text.split(':');
    const iv = Buffer.from(parts.shift(), 'hex');
    const encryptedText = parts.join(':');
    const decipher = crypto.createDecipheriv('aes-256-cbc', SECRET_KEY, iv);
    let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return JSON.parse(decrypted);
}

/**
 * Gera um arquivo de licença.
 * @param {string} clientName - Nome do cliente
 * @param {string} expirationDate - Data de expiração (AAAA-MM-DD)
 */
function generateLicense(clientName, expirationDate) {
    const data = {
        client: clientName,
        expiration: expirationDate,
        created: new Date().toISOString()
    };
    const encrypted = encrypt(data);
    fs.writeFileSync(LICENSE_FILE, encrypted);
    return encrypted;
}

/**
 * Verifica se a licença é válida.
 * @returns {object} Status da licença { valid: boolean, message: string, data: object }
 */
function verifyLicense() {
    if (!fs.existsSync(LICENSE_FILE)) {
        return { valid: false, message: 'Arquivo de licença não encontrado.', data: null };
    }

    try {
        const content = fs.readFileSync(LICENSE_FILE, 'utf8');
        const data = decrypt(content);

        const today = new Date();
        const expiration = new Date(data.expiration);

        // Ajusta fuso horário para comparar apenas a data
        today.setHours(0, 0, 0, 0);
        expiration.setHours(0, 0, 0, 0);

        if (today > expiration) {
            return {
                valid: false,
                message: `Licença expirada em ${data.expiration}`,
                data
            };
        }

        return {
            valid: true,
            message: 'Licença ativa',
            data
        };
    } catch (err) {
        return { valid: false, message: 'Arquivo de licença inválido ou corrompido.', data: null };
    }
}

/**
 * Atualiza o arquivo de licença com uma nova chave.
 * @param {string} key - Nova chave de licença criptografada
 */
function updateLicense(key) {
    try {
        // Tenta descriptografar para validar antes de salvar
        decrypt(key);
        fs.writeFileSync(LICENSE_FILE, key);
        return { success: true };
    } catch (err) {
        return { success: false, error: 'Chave de licença inválida' };
    }
}

module.exports = {
    encrypt,
    decrypt,
    generateLicense,
    verifyLicense,
    updateLicense
};

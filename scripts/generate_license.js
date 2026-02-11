const { generateLicense } = require('../server/licenseUtils');

const args = process.argv.slice(2);

if (args.length < 2) {
    console.log('Uso: node generate_license.js <NomeCliente> <DataExpiracao AAAA-MM-DD>');
    process.exit(1);
}

const client = args[0];
const expiration = args[1];

try {
    const key = generateLicense(client, expiration);
    console.log(`✅ Licença gerada com sucesso para ${client}!`);
    console.log(`📅 Expira em: ${expiration}`);
    console.log(`🔑 Chave salva em license.key`);
    console.log(`\nConteúdo da chave (para cópia/envio):\n${key}`);
} catch (err) {
    console.error('Erro ao gerar licença:', err.message);
}

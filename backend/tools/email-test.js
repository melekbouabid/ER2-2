// Test de l'e-mail d'export mensuel — à lancer APRÈS avoir rempli EMAIL_USER
// et EMAIL_PASS dans backend/.env :
//
//   cd backend && npm run email:test
//
// Envoie immédiatement à l'adresse configurée dans l'admin (Notifications →
// Export mensuel automatique) un e-mail IDENTIQUE à celui de fin de mois, avec
// un fichier Excel d'exemple en pièce jointe. Si vous le recevez, l'export
// mensuel automatique fonctionnera.
require('dotenv').config();
const nodemailer = require('nodemailer');
const { Pool } = require('pg');

const EMAIL_USER = process.env.EMAIL_USER || '';
const EMAIL_PASS = process.env.EMAIL_PASS || '';
const EMAIL_FROM = process.env.EMAIL_FROM || `"The Room Escape Game" <${EMAIL_USER}>`;

async function main() {
  if (!EMAIL_USER || EMAIL_USER === 'your_email@gmail.com' || !EMAIL_PASS || EMAIL_PASS === 'your_app_password') {
    console.error('❌ EMAIL_USER / EMAIL_PASS sont encore des placeholders dans backend/.env.');
    console.error('   1. Activez la validation en 2 étapes sur le compte Google');
    console.error('   2. Créez un mot de passe d\'application : https://myaccount.google.com/apppasswords');
    console.error('   3. Renseignez EMAIL_USER, EMAIL_PASS (16 caractères) et EMAIL_FROM dans backend/.env');
    console.error('   4. Relancez : npm run email:test');
    process.exit(1);
  }

  // Adresse de destination : celle configurée dans l'admin (base app_settings).
  const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT) || 5433,
    database: process.env.DB_NAME || 'escape_room',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASS || 'postgres123'
  });
  let to = '';
  try {
    const { rows } = await pool.query("SELECT value FROM app_settings WHERE key='notification_export_email'");
    to = (rows[0] && rows[0].value || '').trim();
  } finally {
    await pool.end();
  }
  if (!to.includes('@')) {
    console.error('❌ Aucune adresse configurée. Renseignez-la dans l\'admin : Notifications → Export mensuel automatique.');
    process.exit(1);
  }

  // Fichier Excel d'exemple (même format que l'export réel).
  const esc = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const headers = ['ID', 'Type', 'Action', 'Message', 'Admin', 'Réservation', 'Client', 'Scénario', 'Lu', 'Créée le'];
  const sample = [
    [1, 'new-reservation', 'new-reservation', 'Nouvelle réservation: Ahmed Ben Ali — Saw Chapter 1', 'client', '42', 'Ahmed Ben Ali', 'Saw Chapter 1', 'Oui', new Date().toLocaleString('fr-FR')],
    [2, 'status-change', 'confirmed', 'superadmin@gmail.com a confirmé la réservation de Ahmed Ben Ali — Saw Chapter 1', 'superadmin@gmail.com', '42', 'Ahmed Ben Ali', 'Saw Chapter 1', 'Oui', new Date().toLocaleString('fr-FR')],
    [3, 'maintenance', 'maintenance', 'Il est recommandé de sauvegarder les données puis de nettoyer les anciennes réservations.', 'system', '', '', '', 'Non', new Date().toLocaleString('fr-FR')]
  ];
  const html = '<html><head><meta charset="UTF-8"></head><body><table border="1"><tr>'
    + headers.map(h => '<th style="background:#12172a;color:#fff">' + h + '</th>').join('') + '</tr>'
    + sample.map(row => '<tr>' + row.map(v => '<td>' + esc(v) + '</td>').join('') + '</tr>').join('')
    + '</table></body></html>';

  const mailer = nodemailer.createTransport({ service: 'gmail', auth: { user: EMAIL_USER, pass: EMAIL_PASS } });
  console.log(`Envoi du test à ${to} …`);
  await mailer.sendMail({
    from: EMAIL_FROM,
    to,
    subject: 'TEST — Export mensuel des notifications — The Room',
    text: 'Bonjour,\n\nCeci est un TEST de l\'export mensuel automatique des notifications.\n\n'
      + 'Si vous recevez cet e-mail avec sa pièce jointe Excel, l\'export de fin de mois fonctionnera '
      + 'exactement de la même façon : toutes les notifications du mois écoulé y seront jointes, puis '
      + 'supprimées du tableau de bord.\n\nThe Room — Escape Game',
    attachments: [{
      filename: 'notifications-exemple.xls',
      content: html,
      contentType: 'application/vnd.ms-excel'
    }]
  });
  console.log('✅ E-mail de test envoyé à ' + to + ' — vérifiez la boîte de réception (et les spams la première fois).');
}

main().catch(err => {
  console.error('❌ Échec de l\'envoi :', err.message);
  if (String(err.message).includes('535')) {
    console.error('   → Identifiants refusés par Gmail : utilisez un MOT DE PASSE D\'APPLICATION');
    console.error('     (https://myaccount.google.com/apppasswords), pas le mot de passe du compte.');
  }
  process.exit(1);
});

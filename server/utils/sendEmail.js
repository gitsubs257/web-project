const net = require('net');
const tls = require('tls');
const crypto = require('crypto');
const { stripCrlf } = require('./validation');

const SMTP_TIMEOUT_MS = 10000;

/**
 * Minimal built-in SMTP client supporting SMTPS (465) and STARTTLS (587) with AUTH LOGIN.
 * Used as a zero-dependency fallback when nodemailer is not installed.
 */
const sendViaBuiltInSmtp = ({ host, port, secure, user, pass, fromEmail, fromName, to, subject, text, html }) =>
  new Promise((resolve, reject) => {
    let socket = secure
      ? tls.connect({ host, port, servername: host })
      : net.createConnection({ host, port });

    let buffer = '';
    let settled = false;
    let waitingForMultiline = false;
    let currentResolve = null;

    const fail = (err) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      reject(err);
    };

    const attachListeners = (sock) => {
      sock.setTimeout(SMTP_TIMEOUT_MS, () => fail(new Error('SMTP connection timed out')));
      sock.on('error', fail);
      sock.on('data', (chunk) => {
        buffer += chunk.toString('utf8');
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line) continue;
          // Multi-line SMTP responses have '-' at index 3; final line has ' '
          if (line.length >= 4 && line[3] === '-') {
            waitingForMultiline = true;
            continue;
          }
          waitingForMultiline = false;
          if (currentResolve) {
            const cb = currentResolve;
            currentResolve = null;
            cb(line);
          }
        }
      });
    };

    attachListeners(socket);

    const readResponse = () =>
      new Promise((res) => {
        currentResolve = res;
      });

    const sendCommand = async (cmd, expectedCodes) => {
      if (cmd !== null) {
        socket.write(`${cmd}\r\n`);
      }
      const line = await readResponse();
      const code = Number(line.slice(0, 3));
      if (!expectedCodes.includes(code)) {
        throw new Error(`SMTP error (${cmd || 'connect'}): ${line}`);
      }
      return line;
    };

    (async () => {
      // Initial greeting
      await sendCommand(null, [220]);
      await sendCommand(`EHLO ${host}`, [250]);

      if (!secure) {
        await sendCommand('STARTTLS', [220]);
        socket = await new Promise((res, rej) => {
          const tlsSock = tls.connect({ socket, servername: host }, () => res(tlsSock));
          tlsSock.on('error', rej);
        });
        buffer = '';
        attachListeners(socket);
        await sendCommand(`EHLO ${host}`, [250]);
      }

      await sendCommand('AUTH LOGIN', [334]);
      await sendCommand(Buffer.from(user, 'utf8').toString('base64'), [334]);
      await sendCommand(Buffer.from(pass, 'utf8').toString('base64'), [235]);

      await sendCommand(`MAIL FROM:<${fromEmail}>`, [250]);
      await sendCommand(`RCPT TO:<${to}>`, [250, 251]);
      await sendCommand('DATA', [354]);

      const boundary = `ntc_${crypto.randomBytes(12).toString('hex')}`;
      const message = [
        `From: "${fromName}" <${fromEmail}>`,
        `To: <${to}>`,
        `Subject: ${subject}`,
        'MIME-Version: 1.0',
        `Content-Type: multipart/alternative; boundary="${boundary}"`,
        '',
        `--${boundary}`,
        'Content-Type: text/plain; charset="UTF-8"',
        'Content-Transfer-Encoding: 7bit',
        '',
        text || '',
        '',
        `--${boundary}`,
        'Content-Type: text/html; charset="UTF-8"',
        'Content-Transfer-Encoding: 7bit',
        '',
        html || text || '',
        '',
        `--${boundary}--`,
        '.',
      ].join('\r\n');

      // Dot-stuff lines starting with '.' except final terminator
      const stuffed = message.replace(/\r\n\.(?!\r\n|$)/g, '\r\n..');
      await sendCommand(stuffed, [250]);
      await sendCommand('QUIT', [221]);

      if (!settled) {
        settled = true;
        socket.end();
        resolve({ accepted: [to] });
      }
    })().catch(fail);
  });

/**
 * Send an email from the configured support email address.
 * @param {{ to: string, subject: string, html: string, text?: string }} options
 */
const sendEmail = async ({ to, subject, html, text }) => {
  const user = process.env.SMTP_USER || process.env.SUPPORT_EMAIL;
  const pass = process.env.SMTP_PASS;

  if (!user || !pass) {
    const err = new Error(
      'Support email SMTP credentials (SMTP_USER / SMTP_PASS) are not configured in server/.env'
    );
    err.status = 500;
    throw err;
  }

  const fromEmail = stripCrlf(process.env.SUPPORT_EMAIL || user);
  const fromName = stripCrlf(process.env.SUPPORT_EMAIL_NAME || 'Nethaji Tea Company Support');
  const safeTo = stripCrlf(to);
  const safeSubject = stripCrlf(subject);
  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT) || 587;
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;

  // Use nodemailer if installed, otherwise use built-in SMTP client
  try {
    const nodemailer = require('nodemailer');
    const transporter = process.env.SMTP_SERVICE
      ? nodemailer.createTransport({ service: process.env.SMTP_SERVICE, auth: { user, pass }, connectionTimeout: SMTP_TIMEOUT_MS, socketTimeout: SMTP_TIMEOUT_MS })
      : nodemailer.createTransport({ host, port, secure, auth: { user, pass }, connectionTimeout: SMTP_TIMEOUT_MS, socketTimeout: SMTP_TIMEOUT_MS });

    return await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to: safeTo,
      subject: safeSubject,
      text,
      html,
    });
  } catch (err) {
    if (err.code !== 'MODULE_NOT_FOUND') throw err;
    return sendViaBuiltInSmtp({
      host,
      port,
      secure,
      user,
      pass,
      fromEmail,
      fromName,
      to: safeTo,
      subject: safeSubject,
      text,
      html,
    });
  }
};

module.exports = sendEmail;

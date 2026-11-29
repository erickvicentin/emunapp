#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const functionsDir = path.resolve(__dirname, '../functions');
const require = createRequire(import.meta.url);

const { initializeApp, cert, applicationDefault } = require(
  require.resolve('firebase-admin/app', { paths: [functionsDir] })
);
const { getAuth } = require(
  require.resolve('firebase-admin/auth', { paths: [functionsDir] })
);
const { FieldValue, getFirestore } = require(
  require.resolve('firebase-admin/firestore', { paths: [functionsDir] })
);

const ALLOWED_ROLES = new Set(['customer', 'staff', 'administradora']);
const ALLOWED_DATABASES = new Set(['emuna-testing', 'emuna-prod']);
const DEFAULT_DATABASE = 'emuna-testing';

function printUsage() {
  console.log(`Uso:
  GOOGLE_APPLICATION_CREDENTIALS=/ruta/al/serviceAccount.json node scripts/create-user.mjs [opciones]

Opciones:
  --nombre <nombre>         Nombre del usuario
  --apellido <apellido>     Apellido del usuario
  --email <email>           Correo electrónico
  --password <contraseña>   Contraseña (mínimo 6 caracteres)
  --rol <rol>               Rol: customer | staff | administradora
  --db <databaseId>         Base Firestore: emuna-testing (default) | emuna-prod
  -h, --help                Muestra esta ayuda

Si omitís alguna opción, el script te la pedirá de forma interactiva.`);
}

function parseArgs(argv) {
  const parsed = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      parsed.help = true;
      continue;
    }
    if (!arg.startsWith('--')) continue;
    const eqIndex = arg.indexOf('=');
    if (eqIndex !== -1) {
      const key = arg.slice(2, eqIndex);
      parsed[key] = arg.slice(eqIndex + 1);
      continue;
    }
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      parsed[key] = next;
      i += 1;
    } else {
      parsed[key] = '';
    }
  }
  return parsed;
}

async function promptMissingFields(args) {
  const rl = readline.createInterface({ input, output });
  try {
    const ask = async (label, initial, fallback = '') => {
      if (initial !== undefined && String(initial).trim() !== '') {
        return String(initial).trim();
      }
      const suffix = fallback ? ` [${fallback}]` : '';
      const answer = await rl.question(`${label}${suffix}: `);
      return answer.trim() || fallback;
    };

    const nombre = await ask('Nombre', args.nombre);
    const apellido = await ask('Apellido', args.apellido);
    const email = (await ask('Email', args.email)).toLowerCase();
    const password = await ask('Contraseña (mín. 6 caracteres)', args.password);
    const rol = (await ask('Rol (customer | staff | administradora)', args.rol, 'customer')).toLowerCase();
    const databaseId = await ask('Base Firestore (emuna-testing | emuna-prod)', args.db, DEFAULT_DATABASE);

    return { nombre, apellido, email, password, rol, databaseId };
  } finally {
    rl.close();
  }
}

function validateInput({ nombre, apellido, email, password, rol, databaseId }) {
  if (!nombre || !apellido) {
    throw new Error('El nombre y el apellido son obligatorios.');
  }
  if (!email || !email.includes('@')) {
    throw new Error('Ingresá un email válido.');
  }
  if (!password || password.length < 6) {
    throw new Error('La contraseña debe tener al menos 6 caracteres.');
  }
  if (!ALLOWED_ROLES.has(rol)) {
    throw new Error(`Rol inválido "${rol}". Valores permitidos: customer, staff, administradora.`);
  }
  if (!ALLOWED_DATABASES.has(databaseId)) {
    throw new Error(`Base de datos inválida "${databaseId}". Valores permitidos: emuna-testing, emuna-prod.`);
  }
}

function initFirebaseAdmin() {
  const credentialsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (credentialsPath) {
    const serviceAccount = JSON.parse(readFileSync(credentialsPath, 'utf8'));
    initializeApp({
      credential: cert(serviceAccount),
      projectId: serviceAccount.project_id || 'emuna-pilates',
    });
    return;
  }

  initializeApp({
    credential: applicationDefault(),
    projectId: process.env.GOOGLE_CLOUD_PROJECT || 'emuna-pilates',
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printUsage();
    process.exit(0);
  }

  const data = await promptMissingFields(args);
  validateInput(data);

  initFirebaseAdmin();

  const auth = getAuth();
  const db = getFirestore(data.databaseId);

  let userRecord;
  try {
    userRecord = await auth.createUser({
      email: data.email,
      password: data.password,
      displayName: `${data.nombre} ${data.apellido}`.trim(),
      emailVerified: false,
    });

    await auth.setCustomUserClaims(userRecord.uid, { rol: data.rol });

    const userProfile = {
      uid: userRecord.uid,
      email: data.email,
      authEmail: data.email,
      nombre: data.nombre,
      apellido: data.apellido,
      telefono: '',
      fechaNacimiento: '',
      genero: 'no_especificar',
      dni: '',
      photoURL: '',
      rol: data.rol,
      active: true,
      estado: 'activo',
      registroCompleto: true,
      requiereCambioPassword: false,
      porcentajeAsistencia: 0,
      tienePaquete: false,
      inscriptoClases: false,
    };

    await db
      .collection('usuarios')
      .doc(userRecord.uid)
      .set({
        ...userProfile,
        creadoEn: FieldValue.serverTimestamp(),
      });

    console.log('\n✔ Usuario creado correctamente:');
    console.log(`  UID:      ${userRecord.uid}`);
    console.log(`  Nombre:   ${userProfile.nombre} ${userProfile.apellido}`);
    console.log(`  Email:    ${userProfile.email}`);
    console.log(`  Rol:      ${userProfile.rol}`);
    console.log(`  Claims:   ${JSON.stringify({ rol: data.rol })}`);
    console.log(`  Base:     ${data.databaseId} (usuarios/${userRecord.uid})`);
  } catch (error) {
    if (userRecord?.uid) {
      await auth.deleteUser(userRecord.uid).catch(() => {});
    }
    throw error;
  }
}

main().catch((err) => {
  console.error('\n✖ Error al crear el usuario:', err?.message || err);
  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    console.error('ℹ Si no tenés ADC configurado, ejecutá pasando GOOGLE_APPLICATION_CREDENTIALS=/ruta/al/serviceAccount.json');
  }
  process.exit(1);
});

import 'dotenv/config';
import { createApp } from './app.js';
import { connectDB } from './db.js';

const PORT = Number(process.env.PORT) || 3001;

async function start() {
  try {
    await connectDB();
    console.log('Banco conectado.');

    const app = createApp();
    app.listen(PORT, () => {
      console.log(`API rodando em http://localhost:${PORT}`);
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('DATABASE_URL')) {
      console.error('Configure DATABASE_URL em server/.env');
    } else {
      console.error('Falha ao conectar no banco:', msg);
    }
    process.exit(1);
  }
}

start();

import dotenv from 'dotenv';
import { createApp } from './app';

dotenv.config();

const PORT = process.env.PORT ?? 3000;
const app = createApp();

app.listen(PORT, () => {
  console.log(`Smart Parking Lot System running on port ${PORT}`);
  console.log(`Health : http://localhost:${PORT}/health`);
  console.log(`API    : http://localhost:${PORT}/api/parking`);
});

import mongoose from 'mongoose';

export async function connect() {
  let uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/matinee';
  if (process.env.USE_MEMORY_DB === '1') {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const mem = await MongoMemoryServer.create();
    uri = mem.getUri('matinee');
    console.log('Using an in-memory MongoDB (data is lost on restart)');
  }
  await mongoose.connect(uri);
  await Promise.all(mongoose.modelNames().map((m) => mongoose.model(m).syncIndexes()));
}

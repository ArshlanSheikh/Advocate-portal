import mongoose from "mongoose";

const connectDB = async (uriOverride) => {
  const uri = uriOverride || process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI environment variable is not configured.");
  }

  mongoose.set("strictQuery", true);

  const conn = await mongoose.connect(uri, {
    autoIndex: process.env.NODE_ENV !== "production",
  });

  if (process.env.NODE_ENV !== "test") {
    console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
  }

  return conn;
};

export default connectDB;

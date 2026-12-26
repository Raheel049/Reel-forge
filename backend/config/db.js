import mongoose from "mongoose";

let connectPromise = null;

export const dbConnect = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!connectPromise) {
    connectPromise = mongoose
      .connect(process.env.MONGODB_URI)
      .catch((error) => {
        connectPromise = null;
        throw error;
      });
  }

  await connectPromise;
  console.log("Database connected successfully!");
  return mongoose.connection;
};

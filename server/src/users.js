import argon2 from "argon2";
import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 30,
      unique: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
      unique: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
  },
  { timestamps: true }
);

export const User = mongoose.models.User || mongoose.model("User", userSchema);

export function publicUser(doc) {
  if (!doc) return null;
  return {
    id: String(doc._id),
    username: doc.username,
    email: doc.email,
  };
}

export async function createUser({ username, email, password }) {
  const cleanEmail = email.trim().toLowerCase();
  const cleanUsername = username.trim();

  const existing = await User.findOne({
    $or: [{ email: cleanEmail }, { username: cleanUsername }],
  }).lean();

  if (existing) {
    const err = new Error("El correo o nombre de usuario ya está registrado");
    err.status = 409;
    throw err;
  }

  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  const created = await User.create({
    username: cleanUsername,
    email: cleanEmail,
    passwordHash,
  });

  return publicUser(created);
}

export async function verifyUserCredentials({ email, password }) {
  const cleanEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: cleanEmail });
  if (!user) return null;

  const ok = await argon2.verify(user.passwordHash, password);
  if (!ok) return null;

  return publicUser(user);
}
import 'dotenv/config';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'your_secret_key';
if (process.env.NODE_ENV === 'production' &&
    (!process.env.JWT_SECRET || JWT_SECRET.length < 32 || /CHANGEME|your_jwt_secret/i.test(JWT_SECRET))) {
  throw Error('Set a unique JWT_SECRET of at least 32 characters before starting production.');
}

export const generateToken = (payload) => {
  const expiresIn = Math.floor(Date.now() / 1000) + 604800; // 7 days in seconds
  return jwt.sign({ ...payload, exp: expiresIn }, JWT_SECRET, { algorithm: "HS256" });
};

export const verifyToken = (token) => {
  try {
    return jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
  } catch (error) {
    return null;
  }
};

export const decodeToken = (token) => {
  try {
    return jwt.decode(token);
  } catch (error) {
    return null;
  }
};

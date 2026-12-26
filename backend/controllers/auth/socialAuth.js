import refreshTokenModel from '../../models/auth/refreshToken.js'
import { createSession } from '../../utils/createSession.js';
import { generateAccessToken, generateRefreshToken } from '../../utils/generateToken.js';
import { cookieOptions } from '../../utils/cookieOptions.js';

export const googleLogin = async (req, res) => {
    try {
  
      const user = req.user;
  
      const accessToken = generateAccessToken(user._id);
  
      const refreshToken = generateRefreshToken(user._id);
  
      
      await refreshTokenModel.create({
        user: user._id,
        token: refreshToken,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      });

      await createSession(user, refreshToken, req)
  
      res.cookie("accessToken", accessToken, cookieOptions(15 * 60 * 1000));
  
      res.cookie("refreshToken", refreshToken, cookieOptions(30 * 24 * 60 * 60 * 1000));
  
      return res.redirect(`${process.env.FRONTEND_URL || "http://localhost:5173"}/dashboard`);
  
    } catch (error) {
  
      return res.status(500).json({
        message: error.message,
        status: false,
      });
  
    }
  };


  //github login
  export const githubLogin = async (req, res) => {
    try {
  
      const user = req.user;
  
      const accessToken = generateAccessToken(user._id);
  
      const refreshToken = generateRefreshToken(user._id);
  
      await refreshTokenModel.create({
        user: user._id,
        token: refreshToken,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      });
  
      await createSession(user, refreshToken, req);
      
      res.cookie("accessToken", accessToken, cookieOptions(15 * 60 * 1000));
  
      res.cookie("refreshToken", refreshToken, cookieOptions(30 * 24 * 60 * 60 * 1000));
  
      return res.redirect(`${process.env.FRONTEND_URL || "http://localhost:5173"}/dashboard`);
  
    } catch (error) {
  
      return res.status(500).json({
        message: error.message,
        status: false,
      });
  
    }
  };



  export const youtubeCallbackController = (req, res) => {
    console.log(req.user);
    res.send("YouTube Connected Successfully");
};
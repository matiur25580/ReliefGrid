import {Router} from "express";
import mongoose from "mongoose";
export const healthRouter=Router();
healthRouter.get("/",(_req,res)=>res.json({status:"ok",service:"reliefgrid-api",timestamp:new Date().toISOString(),uptimeSeconds:Math.floor(process.uptime()),dependencies:{mongodb:mongoose.connection.readyState===1?"connected":"not-connected"}}));
healthRouter.get("/live",(_req,res)=>res.status(200).json({status:"alive"}));
healthRouter.get("/ready",(_req,res)=>{const ready=mongoose.connection.readyState===1;res.status(ready?200:503).json({status:ready?"ready":"not-ready"});});

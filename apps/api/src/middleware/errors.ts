import type {ErrorRequestHandler,Request,Response} from "express";
import {logger} from "../config/logger.js";
export const notFound=(req:Request,res:Response)=>res.status(404).json({error:{code:"ROUTE_NOT_FOUND",message:"The requested resource was not found."}});
export const errorHandler:ErrorRequestHandler=(error,_req,res,_next)=>{logger.error({err:error},"Unhandled request error");const status=typeof error?.status==="number"?error.status:500;res.status(status).json({error:{code:status>=500?"INTERNAL_ERROR":"REQUEST_ERROR",message:status>=500?"An unexpected error occurred.":String(error.message??"Request failed.")}});};

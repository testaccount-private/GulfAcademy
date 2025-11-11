import { Request, Response, NextFunction } from 'express';
import cors from 'cors';
declare global {
    namespace Express {
        interface Request {
            user?: {
                username: string;
                role: string;
            };
        }
    }
}
export declare const adminMiddleware: (((err: Error, req: Request, res: Response, next: NextFunction) => void) | ((req: Request, res: Response, next: NextFunction) => void | Response<any, Record<string, any>>) | ((req: cors.CorsRequest, res: {
    statusCode?: number | undefined;
    setHeader(key: string, value: string): any;
    end(): any;
}, next: (err?: any) => any) => void))[];

import { Router, type IRouter } from "express";
import healthRouter from "./health";
import gameRouter from "./game";
import roomsRouter from "./rooms";
import recoveryRouter from "./recovery";
import { errors } from "./errors";

const router: IRouter = Router();

router.use(healthRouter);
router.use(gameRouter);
router.use(roomsRouter);
router.use(recoveryRouter);
router.use(errors);

export default router;

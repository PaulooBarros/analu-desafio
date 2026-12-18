import { DateTime } from "luxon";

/** De onde vem o "agora" (instante ISO em UTC). A tela recebe isto por parâmetro. */
export type Now = () => string;

/** Relógio do navegador. Só a página usa; os testes passam um instante fixo. */
export const systemNow: Now = () => DateTime.utc().toISO();

import "@fontsource-variable/inter-tight"; import "@fontsource-variable/geist"; import "@fontsource-variable/geist-mono"; import "@fontsource-variable/bricolage-grotesque"; import "@fontsource-variable/space-grotesk"; import "@fontsource/instrument-serif";
import { FONTS, MONO } from "./theme.ts";
/** Text is measured, so nothing is drawn for keeps until every face is in. */
export const fontsReady = () => Promise.all([...Object.values(FONTS).map((f) => document.fonts.load(`${f.weight} 40px ${f.css.split(",")[0]}`, "Rollo *&")), document.fonts.load(`450 40px ${MONO.split(",")[0]}`), document.fonts.load("500 40px 'Inter Tight Variable'"), document.fonts.ready]);

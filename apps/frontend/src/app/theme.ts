// Written by config-theme (.claude/skills/config-theme): re-run it instead of editing this file.
import { Karla, Geist_Mono, Fraunces } from 'next/font/google';

const fontSans = Karla({ subsets: ['latin'], variable: '--font-sans' });
const fontMono = Geist_Mono({ subsets: ['latin'], variable: '--font-mono' });
const fontDisplay = Fraunces({ subsets: ['latin'], style: ['normal', 'italic'], axes: ['opsz'], variable: '--font-display' });

const fontClassName = `${fontSans.variable} ${fontMono.variable} ${fontDisplay.variable}`;

export const themeClassName = fontClassName;

// Written by config-theme (.claude/skills/config-theme): re-run it instead of editing this file.
import { Karla, Geist_Mono } from 'next/font/google';

const fontSans = Karla({ subsets: ['latin'], variable: '--font-sans' });
const fontMono = Geist_Mono({ subsets: ['latin'], variable: '--font-mono' });

const fontClassName = `${fontSans.variable} ${fontMono.variable}`;

export const themeClassName = fontClassName;

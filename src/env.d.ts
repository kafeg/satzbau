/// <reference types="vite/client" />
declare const __VERSION__: string
declare const __DB__: string
// пакеты записей: путь (в сборке — с хешем) и размер в байтах
declare const __MEDIA__: { letters: { path: string; size: number }; words: { path: string; size: number } }

# FitFlow

Aplikacja Android do zapisywania treningów siłowych i śledzenia postępów. Zbudowana w Expo SDK 58, React Native, TypeScript i Expo Router.

## Uruchomienie aplikacji

Wymagany Node.js 24 lub nowszy. W katalogu projektu:

```bash
npm install
npm start
```

Otwórz projekt w Expo Go albo emulatorze Androida (`npm run android`). Dziennik zapisuje dane lokalnie w SQLite i działa bez internetu.

## Funkcje

- Dziennik: tworzenie, przeglądanie, edycja i usuwanie treningów.
- Ćwiczenia startowe i własne; serie, ciężar, powtórzenia oraz notatki.
- Historia i wykres najwyższego ciężaru z przypomnieniem, by porównywać również powtórzenia.
- Opcjonalne sugestie AI na podstawie historii przez wdrożony Cloudflare Worker. Klucz OpenAI pozostaje po stronie Workera.

## Sugestie AI na telefonie

Publiczny adres Workera jest wpisany w aplikacji. Do korzystania z sugestii na telefonie nie trzeba uruchamiać komputera. Sekret OpenAI dodaje właściciel konta Cloudflare poleceniem w katalogu `server/`:

```powershell
npx wrangler secret put OPENAI_API_KEY
```

Klucz wkleja się do ukrytego monitu terminala, nigdy do kodu ani czatu. Szczegóły wdrożenia i limitów są w [instrukcji Workera](server/README.md). Sugestie są dobrowolne; aplikacja wysyła tylko skrót ostatnich treningów po naciśnięciu przycisku i zapisuje wynik lokalnie.

## Instalacja na Androidzie

Profil `preview` w `eas.json` tworzy plik APK do bezpośredniej instalacji. Zaloguj się do Expo i uruchom build w chmurze:

```powershell
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile preview
```

Po zakończeniu pobierz APK z linku podanego przez EAS i otwórz go na telefonie. Zainstalowana aplikacja korzysta z wdrożonego Workera bez uruchamiania serwera na komputerze.

## Struktura

- `src/app` — widoki Expo Router.
- `src/data/database.ts` — operacje na dzienniku.
- `server/ai-worker.js` — wdrożony pośrednik dla AI.

Konta, synchronizacja, społeczność, GPS, bieganie i generowanie planów nie należą do pierwszej wersji.

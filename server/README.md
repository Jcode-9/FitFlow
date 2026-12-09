# FitFlow AI – wdrożenie pokazu

Worker działa w Cloudflare bez komputera po wdrożeniu. Klucz OpenAI jest sekretem Workera i nigdy nie trafia do aplikacji ani GitHuba. Konto Workers Free wystarcza do małego pokazu; wywołania OpenAI są rozliczane osobno.

1. Załóż konto na https://dash.cloudflare.com/sign-up i wybierz **Workers & Pages / Free**.
2. W katalogu `server/` zaloguj się: `npx wrangler login`.
3. Utwórz limit użycia: `npx wrangler kv namespace create USAGE`. Skopiuj otrzymane `id`.
4. Skopiuj `wrangler.example.toml` do `wrangler.toml`, wpisz tam `id`. W pliku nie umieszczaj klucza API.
5. Wykonaj `npx wrangler deploy` w katalogu `server/` i skopiuj publiczny adres Workera.
6. Utwórz nowy klucz OpenAI z uprawnieniami tylko do wywoływania Responses API. W katalogu `server/` wykonaj `npx wrangler secret put OPENAI_API_KEY` i wklej klucz do ukrytego monitu terminala. Nie wklejaj go do czatu ani repozytorium. Sprawdź `https://TWOJ-WORKER.workers.dev/health`; odpowiedź powinna zawierać `"ready":true`.
7. Podczas tworzenia wydania aplikacji ustaw **publiczny adres Workera** jako `EXPO_PUBLIC_AI_API_URL` (bez `/suggest`), np. w zmiennych środowiskowych EAS dla środowiska używanego przez build. Nie wpisuj tu klucza OpenAI. Zbuduj nową wersję aplikacji lub opublikuj aktualizację OTA dla istniejącego builda.

Worker dopuszcza maksymalnie 12 próśb dziennie globalnie i 3 na godzinę z jednego adresu IP. Limit KV jest przybliżony przy jednoczesnych żądaniach z różnych lokalizacji, dlatego dodatkowo ustaw niski budżet projektu w panelu OpenAI. Każda prośba ma ograniczony rozmiar, model `gpt-6-luna` i limit 700 tokenów odpowiedzi. Wynik jest zapisywany lokalnie na telefonie; ponowne otwarcie zakładki nie wykonuje nowego płatnego wywołania.

Do lokalnego uruchomienia Expo wpisz publiczny adres Workera w ignorowanym przez Git pliku `.env` jako `EXPO_PUBLIC_AI_API_URL=https://TWOJ-WORKER.workers.dev`.

# FitFlow AI – wdrożenie pokazu

Worker działa w Cloudflare bez komputera po wdrożeniu. Klucz OpenAI jest sekretem Workera i nigdy nie trafia do aplikacji ani GitHuba. Konto Workers Free wystarcza do małego pokazu; wywołania OpenAI są rozliczane osobno.

Worker FitFlow jest wdrożony pod adresem `https://fitflow-ai-demo.fitflow-ai-api.workers.dev`. Lokalny `wrangler.toml` jest ignorowany przez Git i zawiera identyfikator magazynu KV `USAGE`. Plik `wrangler.example.toml` służy do odtworzenia konfiguracji na innym komputerze.

Do uruchomienia usługi pozostało dodanie sekretu:

1. Utwórz nowy klucz OpenAI z uprawnieniami tylko do wywoływania Responses API.
2. W katalogu `server/` wykonaj `npx wrangler secret put OPENAI_API_KEY` i wklej klucz do ukrytego monitu terminala. Nie wklejaj go do czatu ani repozytorium.
3. Otwórz `https://fitflow-ai-demo.fitflow-ai-api.workers.dev/health`; odpowiedź powinna zawierać `"ready":true`.
4. Zbuduj nową wersję aplikacji lub opublikuj aktualizację OTA dla istniejącego builda. Aplikacja ma już wpisany publiczny adres Workera. Zmienna `EXPO_PUBLIC_AI_API_URL` pozwala później użyć innego adresu, ale nie jest potrzebna do tego pokazu. Nigdy nie wpisuj tam klucza OpenAI.

Worker dopuszcza maksymalnie 12 próśb dziennie globalnie i 3 na godzinę z jednego adresu IP. Limit KV jest przybliżony przy jednoczesnych żądaniach z różnych lokalizacji, dlatego dodatkowo ustaw niski budżet projektu w panelu OpenAI. Każda prośba ma ograniczony rozmiar, model `gpt-6-luna` i limit 700 tokenów odpowiedzi. Wynik jest zapisywany lokalnie na telefonie; ponowne otwarcie zakładki nie wykonuje nowego płatnego wywołania.

Na innym koncie Cloudflare skopiuj `wrangler.example.toml` do `wrangler.toml`, wpisz identyfikator własnej przestrzeni KV `USAGE`, wdróż Workera poleceniem `npx wrangler deploy` i ustaw jego adres w `EXPO_PUBLIC_AI_API_URL` podczas budowania aplikacji.

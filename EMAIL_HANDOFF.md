# Email handoff (ready to connect)

Sve je pripremljeno u aplikaciji. Klijent/IT treba samo povezati domenu i DNS.

## 1) Env varijable (produkcija)

Postaviti ove varijable na server/deploy platformi:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `ADMIN_PASSWORD`
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL` (npr. `Podravka Game <noreply@njihova-domena.ba>`)
- `APP_BRAND_NAME` (opcionalno, default: `Podravka Game`)

## 2) Sta je vec implementirano

- Mail korisniku samo kad admin odobri prijavu.
- Admin test endpoint za email:
  - `POST /api/admin/test-email`
  - header: `x-admin-password: <ADMIN_PASSWORD>`
  - body: `{ "email": "test@domena.ba" }`

## 3) Sta klijent/IT treba uraditi

- U Resend dashboardu dodati produkcijsku domenu.
- Dodati SPF/DKIM DNS zapise koje Resend prikaze.
- Potvrditi da je domena verifikovana.
- Dostaviti finalnu `FROM` adresu za `RESEND_FROM_EMAIL`.

## 4) Brzi test nakon povezivanja

1. Posalji novu prijavu na landing stranici -> nema automatskog maila u ovoj fazi.
2. U admin panelu approve prijave -> korisnik dobija mail "odobreno / ucestvujete".


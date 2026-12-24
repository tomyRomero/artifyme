# ArtifyMe

Draw something with crayons, say what it is, and ArtifyMe paints it. The model gets your lines as well as your words, so the painting keeps the shape of the drawing.

It has three parts: an Expo (React Native) app for phone, iPad and browser, an ASP.NET Core API on SQL Server, and a Python service that runs the model.

|Draw|Say what it is|Watch it get colored in|Keep both|
|:---:|:---:|:---:|:---:|
|<img src="images/draw.png" width="180" alt="A drawing of mountains and a lake">|<img src="images/describe.png" width="180" alt="The words and the style">|<img src="images/painting.png" width="180" alt="A crayon coloring in the painting">|<img src="images/artwork-dark.png" width="180" alt="The drawing and its painting">|

|iPad|Browser|
|:---:|:---:|
|<img src="images/ipad-draw.png" width="365" alt="Drawing on an iPad">|<img src="images/browser-artwork.png" width="405" alt="A finished painting in a browser">|

## How it works

```mermaid
flowchart LR
    App["App<br/>Expo, React Native"]
    API["API<br/>ASP.NET Core"]
    DB[("SQL Server")]
    Painter["Image service<br/>FastAPI, Stable Diffusion"]
    Bucket[("Image bucket<br/>Cloudflare R2")]
    Push["Expo push service"]

    App -->|"sketch and words"| API
    API -->|"saves the job first"| DB
    API -->|"PUT /jobs/{id}"| Painter
    API -->|"images"| Bucket
    Bucket -->|"signed links"| App
    API -->|"it's ready"| Push
    Push --> App
```

A drawing is kept as strokes on a 512 by 768 sheet, the size the model paints. Every screen only scales it.

A background worker in the API sends each job to the image service and checks on it every second. The image service turns the sketch into white lines on black, and [ControlNet](https://huggingface.co/lllyasviel/control_v11p_sd15_scribble) holds [Stable Diffusion 1.5](https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5) to them while it paints from the words.

GPU time costs money, so a person gets 30 paintings a day, everyone together 500, and one address five new accounts.

## Three decisions

### A painting survives a restart

Either service can restart halfway through a painting. So the API saves a row first, random seed included, and the row's id is also the job's id. If a job is sent again, the image service answers with the one it has and doesn't paint it twice. Its jobs live in memory, so if it restarts, the API sends the same sketch, words and seed again and the painting starts over. After twelve tries, about seven minutes, the API gives up and says so.

[GenerationProcessor.cs](backend/Generations/GenerationProcessor.cs), [jobs.py](inference/app/jobs.py)

### A copied refresh token ends the session

A refresh token lasts 90 days, so it's worth stealing. Each works once and is swapped for a new one. If a used one comes back, the API can't tell owner from thief, and ends the session for both. A phone can also lose the new one to a dropped connection, so for a minute it can send the old one again, as long as the new one hasn't been used. After that it has to sign in. A stolen access token also keeps working until its 15 minutes are up.

[SessionService.cs](backend/Auth/SessionService.cs), [client.ts](frontend/src/api/client.ts)

### The coloring in is the real painting

I didn't want a spinner, or an animation that pretends. After every step the image service makes a small preview of the unfinished painting, and the app uses it as the crayon's color. The crayon is as far down the page as the model is through its steps. A full decode each time would slow it down, so the preview is one matrix multiplication and its colors are only close.

[generators.py](inference/app/generators.py), [Scribble.tsx](frontend/src/components/artwork/Scribble.tsx)

## Running it

You need Docker and Node 26. This runs everything, with a stand-in for the model:

```sh
cp .env-example .env    # set MSSQL_SA_PASSWORD, and JWT_SECRET (openssl rand -base64 48)
docker compose --profile app up -d --build --wait
cd frontend
cp .env-example .env    # for a phone, your computer's network address
npm install
npm run web             # or npm start, for Expo Go in a simulator
```

For an iPhone, run `npx expo run:ios --device`. It needs Xcode and a paid Apple developer account, for the notifications. The App Store's Expo Go no longer opens SDK 57.

On Apple silicon, turn on Rosetta in Docker Desktop, or SQL Server crashes.

To work on the API, with the .NET 10 SDK:

```sh
docker compose up -d --wait    # only SQL Server
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Server=localhost,14331;Database=ArtifyMe;User ID=sa;Password=<MSSQL_SA_PASSWORD>;TrustServerCertificate=True" --project backend
dotnet user-secrets set "JwtSettings:Secret" "$(openssl rand -base64 48)" --project backend
dotnet run --project backend
```

The image service is Python 3.12 with [uv](https://docs.astral.sh/uv/). In `inference/`, `uv run uvicorn app.main:app --port 8000` starts the stand-in. The real model is a 3 GB download and needs 8 GB of memory:

```sh
INFERENCE_MODE=real INFERENCE_API_KEY=<key> uv run --extra real uvicorn app.main:app --port 8000
```

Give the API the same key as `Inference:ApiKey`. Images stay in a local folder until the four `R2:` settings are filled in, which a deployed API needs.

### Deploying

1. Image service first: the API sends jobs with `PUT`, which an older one doesn't know. [modal_app.py](inference/modal_app.py) puts it on a cloud GPU.
2. Stop the API, run `dotnet tool restore`, then `dotnet ef database update --project backend` with `ConnectionStrings__DefaultConnection` set, and start the new version.
3. Behind a proxy, name it in `ForwardedHeaders:KnownProxies` (a range goes in `ForwardedHeaders:KnownNetworks`), like `ForwardedHeaders__KnownProxies__0=10.0.0.7`. Otherwise all visitors share its address, and its five new accounts a day.
4. The browser version goes last, because an older API refuses its sign-ins. Put the web address in the API's `Cors:AllowedOrigins`, and allow `GET` from it in the bucket's CORS rules, or Save and Share fail.

## Tests

The API's tests go through the real request pipeline, with SQLite and fakes for the outside services. Many are about things going wrong, like two workers on one job. The app's tests use the screens by role and label. The model itself has no automated test.

GitHub runs all of them on every pull request, along with the iOS bundle, the web build, the migrations on a real SQL Server, and a scan of the history for secrets. It also starts the whole app in Docker and takes a drawing from a new account to the finished painting, killing the image service on the way.

## Contact

Made by Tomy F. Romero. Questions are welcome at tomyfletcher99@hotmail.com. [LinkedIn](https://www.linkedin.com/in/tomyromero/), [portfolio](https://tomyromero.vercel.app).

The font is [Nunito](https://fonts.google.com/specimen/Nunito), or the system's rounded face on an iPhone.

© 2024-2026 Tomy F. Romero. All rights reserved. The code is public to read, but isn't licensed for reuse; see [LICENSE](LICENSE).

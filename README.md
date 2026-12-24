# Old Max

**[old-max.pages.dev](https://old-max.pages.dev)** · [try it with a sample log](https://old-max.pages.dev/app?log=sample), no account needed

Old Max puts a date next to every weight in your Hevy log: the day it was the heaviest you had ever lifted. Then you watch that max cool into a warm-up.

![185 is your warm-up: the front page, with a slider over three years of bench press](docs/warm-up.jpg)

A new max is rare. A weight that quietly got lighter happens all the time, and a personal-record list never shows it. Color carries one idea on every screen: orange is the most you could lift that day, gray is easy.

| | |
|---|---|
| ![Every bench press in three years, one lane per weight](docs/every-bench-press.jpg) | ![The last workout, each set next to the day it was the max](docs/last-workout.jpg) |
| Every lift, one lane per weight. Dotted lines are time off. | Your last workout. Five of these six weights used to be the max. |

## Check it in two minutes

1. Open the [sample log](https://old-max.pages.dev/app?log=sample). Walt is made up and labeled as such.
2. Press 95, 135, 185, 205, 225 or 245 under the bar, then drag the handle back to the day it was too heavy.
3. Scroll to his last workout and press **When it was the max**.
4. Open **Every lift**, then **Bench Press**. Pick a lane to read that weight's life.
5. **Save as a picture** draws a card in your browser, ready to send to a friend.
6. With your own account: **Open my Hevy log**, then **Connect Hevy**. Access is read-only. Your name in the corner opens the menu with **Disconnect and delete**.

No Hevy account at hand? The same page opens a Hevy export file, and the file never leaves your device.

## How it decides

- **The most you can lift** on a day is the best estimated single (Epley, sets longer than 12 reps count as 12) from the last 84 days of that lift.
- **Heat** is the weight divided by that number. A break makes the estimate drop, so an old weight turns orange again.
- **Your max** is a weight heavier than anything before it in the log. The first two sessions of a lift only set the starting point.
- **Warm-up** means a heavier set followed that day and the weight was under 80% of the most you could lift.

The rules live in [`src/core/lives.ts`](src/core/lives.ts) and [`src/core/chapters.ts`](src/core/chapters.ts).

## Does it happen to other people?

We checked before building. 52 lifters keep Hevy or Strong exports in their own public GitHub repositories. We ran the code of this site over all of them, 103,844 sets.

| | |
|---|---|
| Lifters with an old max that became a set on the way up | 49 of 52 |
| Median time from max to a set on the way up | 31 days, over 772 old maxes |
| Old maxes later lifted for more reps than on the day they were the max | 471 of 772 |
| Training days with an old max among the sets on the way up | 1,162 of 4,125 |

Totals are in [`results/logs.json`](results/logs.json), the script is [`scripts/measure.ts`](scripts/measure.ts). The files belong to the people who wrote them, so they are not in this repository and nobody is named.

Two things did not work, and the site says so. Guessing when the next max will cool missed by 78% at the median, so there are no forecasts. And color does not show effort: people rated easy and heavy sets about the same, 8.7 to 9.1 out of 10.

## Where your data goes

The page asks `api.hevyapp.com` for your workouts itself and keeps them in IndexedDB. Our server is four small functions that trade the OAuth code for a key and renew it. The keys sit in encrypted, HttpOnly cookies. There is no database, no analytics and no AI.

- Read-only scopes: workouts, exercise names, profile.
- After the first read only changes are asked for.
- Refresh keys work once, so tabs take turns through the Web Locks API.
- A log belongs to one Hevy account id. Another person on the same browser never sees it.
- When Hevy says 429, the page waits a minute and goes on.

## Run it

```sh
npm install
npm run dev      # the site at localhost:4517, sample log and export files work
npm test         # 45 unit tests
npm run e2e      # 14 browser tests of the built site with a pretend Hevy, after npm run build
```

To connect real accounts, register an app at [developers.hevy.com](https://developers.hevy.com) with the redirect `https://<your site>/api/callback`, deploy to Cloudflare Pages and set `HEVY_CLIENT_ID`, `HEVY_CLIENT_SECRET` and a random `SESSION_KEY` as secrets.

TypeScript and Vite, no framework, no runtime dependencies. Type is Clash Display and Switzer from Fontshare, under the ITF Free Font License.

## What it can't do

It doesn't know what you lifted before you started the log. It leaves out assisted lifts, planks, runs and bodyweight sets, because they have no weight to follow. The estimate is only as good as the sets behind it.

Old Max is an independent companion for Hevy. Hevy did not make it and does not endorse it. Code is under the [MIT license](LICENSE).

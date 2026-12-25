# Old Max

**[old-max.pages.dev](https://old-max.pages.dev)** · [try it with a sample log](https://old-max.pages.dev/app?log=sample), no account needed

Your old max is your warm-up now. Old Max reads your Hevy log and remembers when each weight was your max. Then it sets out today's warm-up and marks the old maxes in it.

![The front page: 185 on the bar, with a slider over three years of bench press](docs/warm-up.jpg)

A new max is rare. A weight that quietly got lighter happens all the time, and a personal-record list never shows it. Color carries one idea on every screen: orange iron is close to the most you could lift that day, gray is far below it.

| | |
|---|---|
| ![Today: 225 on the bench, the steps up to it and the plates to change](docs/today.jpg) | ![Twelve bench press maxes over three years, one rod each](docs/every-bench-press.jpg) |
| **Today.** Say what you lift. Get the way up to it, plate by plate. | **Lifts.** One rod per old max. It starts hot and cools as you get stronger. |

## Check it in two minutes

1. Open the [sample log](https://old-max.pages.dev/app?log=sample). Walt is made up and labeled as such.
2. Press **Today**. It starts from 205, the heaviest weight he did for three reps or more last time. Press **Done, next is 135** and watch the bar load. Keep going until the bar holds 205, then tap 7 under **How did 205 go?**
3. Type 250 instead, a weight he has never lifted, and see what changes.
4. Press **Workouts**, pick 185 under the bar and drag the handle back to the day it was too heavy. **Save as a picture** draws a card in your browser.
5. Press **Lifts**, then **Bench Press**. Pick a rod to read that weight's life.
6. **My gym**, in the menu under his name, is for your bar, your plates and where a warm-up ends.
7. With your own account: on the front page press **Open my Hevy log**, then **Connect Hevy**. Access is read-only. Your name in the corner opens the menu with **Disconnect and delete**.

No Hevy account at hand? The same page opens a Hevy export file, and the file never leaves your device.

## How it decides

- **The most you can lift** on a day is the best estimated single (Epley, sets longer than 12 reps count as 12) from the last 84 days of that lift.
- **Heat** is the weight divided by that number. A break makes the estimate drop, so an old weight turns orange again.
- **Your max** is a weight heavier than anything before it in the log. The first two sessions of a lift only set the starting point.
- **Warm-up** means a heavier set followed that day and the weight was under 80% of the most you could lift. My gym moves that line between 60% and 90%.
- **The way up** to a weight is copied from the day in the past year when you worked up to the closest weight, within 12%. The page names that day. A step your plates can't make moves to the nearest load they can, and the page says so. A set nearly as heavy as the top one does not count as a warm-up. If the log has none, the steps are ours and the page says so: a plain ramp that stops at your old maxes where one is close, and at loads with few plates where none is.
- **Plates** are the shortest pile that your own set of plates can make.

The rules live in [`lives.ts`](src/core/lives.ts), [`chapters.ts`](src/core/chapters.ts), [`rack.ts`](src/core/rack.ts) and [`units.ts`](src/core/units.ts).

## Does it happen to other people?

We checked before building. 52 lifters keep Hevy or Strong exports in their own public GitHub repositories. We ran the code of this site over all of them, 103,844 sets.

| | |
|---|---|
| Lifters with an old max that became a warm-up | 48 of 52 |
| Old maxes that have become a warm-up so far | 717 of 1,969 |
| Median time from max to warm-up, over those 717 | 36 days |
| Of those 717, later lifted for more reps than on the day they were the max | 443 |
| Training days with an old max among the warm-ups | 1,113 of 4,125 |
| Warm-ups on Today copied from the log, not made up by us | 79 of 117 |
| Warm-ups on Today with at least one dated step | 59 of 117 |

The training days are those with at least one lift that already had ten sessions behind it. The last two rows take the six most trained lifts of each of the 21 Hevy logs, at the last working weight. Lifts with fewer than ten sessions, and weights light enough to need no warm-up, are left out. Somebody who was already strong on the first day of the log sees fewer dates: their light weights never were a max in it.

Totals are in [`results/logs.json`](results/logs.json), the script is [`scripts/measure.ts`](scripts/measure.ts). The files belong to the people who wrote them, so they are not in this repository and nobody is named.

Two things did not work. Guessing when the next max will cool missed by 75% at the median, so there are no forecasts. And color does not show effort: in 819 sets of five reps or fewer that people rated 5 or higher, not counting the first five days of a lift, light and heavy ones came out about the same, 8.7 to 9.1 out of 10. The site says that color is weight next to your best and nothing else.

## Where your data goes

The page asks `api.hevyapp.com` for your workouts itself and keeps them in IndexedDB. Our server is four small functions that trade the OAuth code for a key and renew it. The keys sit in encrypted, HttpOnly cookies. There is no database, no analytics and no AI.

- Read-only scopes: workouts, exercise names, profile.
- After the first read only changes are asked for.
- Refresh keys work once, so tabs take turns through the Web Locks API.
- A log belongs to one Hevy account id. When another account signs in, the old log is deleted before the new one is read, and it stays hidden if Hevy breaks in between.
- Deleting a log also ends the sign-in, even when the log came from a file.
- When Hevy says 429, the page waits a minute and goes on.

## Run it

```sh
npm install
npm run fonts    # three font files from Fontshare, whose license keeps them out of repositories
npm run dev      # the site at localhost:4517, sample log and export files work
npm test         # 75 unit tests
npm run e2e      # 42 browser tests of the built site with a pretend Hevy, after npm run build
```

To connect real accounts, register an app at [developers.hevy.com](https://developers.hevy.com) with the redirect `https://<your site>/api/callback`, deploy to Cloudflare Pages and set `HEVY_CLIENT_ID`, `HEVY_CLIENT_SECRET` and a random `SESSION_KEY` as secrets.

TypeScript and Vite, no framework, no runtime dependencies. Type is Clash Display and Switzer from [Fontshare](https://www.fontshare.com/licenses/itf-ffl), under the ITF Free Font License.

## What it can't do

It can't write to Hevy, so the set you just did still has to be logged there. It doesn't know what you lifted before you started the log. It leaves out assisted lifts, planks, runs and bodyweight sets, because they have no weight to follow. The estimate is only as good as the sets behind it.

Old Max is an independent companion for Hevy. Hevy did not make it and does not endorse it. Code is under the [MIT license](LICENSE).

# RoleTrack

RoleTrack is a job application tracker for people who want one place to keep openings, application dates, links, and interview notes. It gives an applicant a view of their pipeline and makes individual applications easy to find and update.

![RoleTrack dashboard showing sample applications in several stages](docs/screenshots/dashboard.png)

[View the mobile dashboard](docs/screenshots/mobile.png).

## Features

- Save an opening with a company, role, location, work arrangement, posting URL, application date, and notes.
- Move applications through Saved, Applied, Interview, Offer, or Rejected. Update or delete entries as needed.
- Search by company, role, or location, filter by stage, and sort by creation or update date. Pipeline counts cover all applications.
- Use the dashboard on desktop or mobile. The form shows validation feedback and deletion requires confirmation.

## Quick demo

Requires Node.js 22 or later, npm, and an Internet connection for the first install and MongoDB binary download.

```sh
git clone https://github.com/Yaswanthkongara/roletrack.git
cd roletrack
npm ci
npm run demo
```

Open [localhost on port 5000](http://127.0.0.1:5000). The demo starts a real temporary MongoDB instance and adds fictional applications. Demo edits are discarded when you stop it with `Ctrl+C`. Set `DEMO_PORT` if port 5000 is occupied.

To try the core workflow, add an application, search for its company, edit it to move it to Interview, reload to check that it is still there, then delete it. Clear filters or select the new stage after a status change if the entry is outside the current view.

## Run with persistent storage

1. Run `npm ci` from the repository root.
2. Start your local MongoDB service, or prepare a MongoDB Atlas connection string with database access.
3. Copy `server/.env.example` to `server/.env`. Set `MONGODB_URI` there. Leave `PORT=5000` to match the development proxy.
4. Run `npm run dev` and open [the Vite development server](http://localhost:5173).

For a single-server run, use `npm run build` followed by `npm start` and open [the Express server](http://127.0.0.1:5000). Express serves the built dashboard and the API on the same port.

## Architecture and stack

React renders the dashboard and sends JSON requests to `/api`. Vite proxies these requests to Express during development. Express validates the request and delegates persistence to a Mongoose model in MongoDB. The client refreshes the list and counts after a successful change. A date-only application field stores a calendar day, which avoids shifts caused by timezone conversion.

| Area | Implementation |
| --- | --- |
| `client/` | React, Vite, dashboard, application form, and API requests |
| `server/src/` | Node.js, Express, validation, and MongoDB access through Mongoose |
| `server/test/` | Node.js test runner with HTTP requests against a temporary MongoDB database |
| `server/scripts/demo.js` | Temporary MongoDB with fictional records for trying the dashboard |

| Method and path | Behavior |
| --- | --- |
| `GET /api/health` | Reports API and database readiness |
| `GET /api/applications` | Returns `{ applications, summary }`. Supports `q`, `status`, and `sort` |
| `POST /api/applications` | Creates an application and returns `201` with `{ application }` |
| `PATCH /api/applications/:id` | Updates supplied fields and returns `{ application }` |
| `DELETE /api/applications/:id` | Deletes the application and returns `204` |

Company and role are required. The server validates stages, date-only values, and HTTP or HTTPS posting URLs. Invalid input returns a readable error with field messages where applicable. A valid ID with no matching record returns `404`.

## Verification

```sh
npm test
npm run build
```

The API suite exercises create, list, search, filter, sort, update, delete, validation, and database persistence. It uses a temporary MongoDB instance, so the tests can run without an Atlas account or a MongoDB service. The first test run may download the MongoDB binary.

The browser checks covered required-field validation, creating and updating an application, search, filters and sort order, persistence after reloading, canceling and confirming deletion, retry after a failed API request, and opening the form at a mobile viewport. Keyboard checks covered dialog focus, Escape to close, focus restoration, and field feedback.

## Known limitations

- RoleTrack is a single-user tracker. Run it locally or behind private access if you are using real application data.
- Search and filtering are designed for a personal list. The current API returns all matches in one response.

## Code0 development experience

The four reviews below used OpenRouter within the Code0 VS Code extension.

| Activity | How Code0 helped | Independent check and outcome |
| --- | --- | --- |
| React search and request cancellation | Traced the debounce, request cancellation, and guard against stale responses. It noted that previous results stay visible during a refresh. | Delayed a search response in Chrome, then ran a second search. Chrome canceled the first request and kept the second result. |
| Express partial updates | Reviewed how `PATCH` handles omitted fields and called out the risk of submitting the entire edit form from a stale tab. | Confirmed that concurrent API updates to different fields both persisted and omitted notes were preserved. The browser sends every form field on save, so edits from two tabs can overwrite each other. |
| Date validation and display | Walked through the `YYYY-MM-DD` check and UTC round trip and suggested boundary dates to try. | Verified that the API stored `2000-02-29` and returned `400` for `1900-02-29` and April 31. The source explicitly rejects year zero. Chrome showed the same stored calendar day in Kolkata and Los Angeles. |
| MongoDB integration tests | Traced the filtered query and separate aggregation for global counts. It suggested verifying database isolation and testing overlapping edits. | Ran all eight tests against a real temporary MongoDB server. Additional HTTP checks verified literal `C++` and `.*` searches and global stage counts even when a search returned zero rows. |

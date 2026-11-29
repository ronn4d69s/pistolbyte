# Pistolbyte

Pistolbyte records dummy spray-gun exchanges and corrections on a shared Supabase database. Use the same interface on a phone or PC. The project is a demo until company approval. Use fictional records and keep it disconnected from equipment.

## Operation

- Record a normal exchange in four actions: select the robot, select the installed gun, select the reason, then save. Check the displayed removed gun against the physical unit.
- The robot card shows the last confirmed installation. An unsent entry is displayed separately. Finish syncing an entry before entering another exchange for the same robot. Other robots remain available.
- The normal history starts with the latest ten entries. **Visa fler** loads ten more. The history filter queries the server for pending, untransferred or transferred records. The untransferred total covers the complete confirmed backlog.
- From a pending exchange, **Korrigera robot** opens the affected robot in correction mode. Verify the physical state and record the correction separately. Return to the pending exchange and confirm it once the conflict is resolved.
- Mark a confirmed exchange as transferred only after the manual entry was checked in the receiving log. A transfer mark records the operator's confirmation. To fix a mistaken mark, check the receiving log before undoing it.
- If a previously verified editing session is still valid, an open app can queue dummy exchanges offline. A cold offline start requires reconnecting and verifying the session before editing.

## Recover from a failed sync

1. Leave the affected browser's site data intact.
2. If there is an unsent entry, wait for reconnection or use **Uppdatera**. Sign in again if prompted.
3. Check that the sending queue clears and the shared-save indicator appears. Do not enter the same exchange again by hand.
4. If the problem continues, check the project's availability, record the failure time and contact its maintainer. Keep the original queue on the original device until its UUID is confirmed on the server.
5. For recovery of a dummy database, apply the verified schema to an isolated target first. Create fresh dummy Auth users, map membership IDs, then restore the data in foreign-key order. Recheck row counts, roles, mounted state, and Realtime before switching any client. Keep schema and data archives separately in restricted storage.

## Candidate verification

Run the local Node regression suite from the repository root.

```sh
node --test tests/regression.cjs
```

The optional browser fixture uses Playwright and artificial responses. It checks the four clicks, a single send, and the viewport layout at phone and desktop widths. Install Playwright and Chromium in a test workspace, or point `PISTOLBYTE_BROWSER_EXECUTABLE` at a permitted local Chromium browser, then run:

```sh
node tests/browser.cjs
```

The database scripts belong to the private project delivery record. Apply the transfer/count and clock scripts in that order after the ST-013 confirmation functions, on an isolated dummy target. Before enabling the candidate publicly, validate compatibility against an older client and run the phone/PC checklist, including dropped responses, offline restart, different-robot queues, transfer reversal, history paging and reconnect. Keep the stable baseline and a tested rollback available.

To include the previous client in the same browser run, set `PISTOLBYTE_BASELINE_DIR` to a local checkout of the verified baseline. The test also runs the candidate against responses shaped like the older database. All variants use fictional fixtures. The input timing is an automated browser interaction measurement, with shared-database acknowledgement checked separately.

## Compatibility and maintenance

- Keep the existing event-ID lookup available during upgrades. It confirms that a queued UUID already exists before a retry.
- Older databases can continue to serve the basic columns. Cancellation, transfer actions and confirmation details depend on the corresponding server functions. The app hides or disables an optional action until its server function is available.
- An older client may display a cancelled exchange as active. Preserve its event-ID lookup, but prevent it from transferring or confirming the cancelled record on the server. Pause manual transfer until the device shows **Annullerade**.
- Cache the history-query and event-delivery scripts together with the app. For a future update, move the asset versions and the service worker cache together.

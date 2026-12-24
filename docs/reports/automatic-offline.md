# Automatic diner offline preparation

The diner page prepares its application, local games, public menu data and supported public images in the background after an online visit. No Save action is needed. Wait for the ready message before disconnecting. Previously visited NFC codes can then redirect to their saved restaurant page on the same browser and origin.

An entirely new device with no connection and no previously installed or cached content cannot download the page or games. Browser storage may also be cleared or evicted. Online access is needed to refresh data and for server-authoritative actions such as ranked results, spins and submissions. Offline trivia offers local number practice.

The initial JavaScript dependency graph is 266.94 kB raw and 85.62 kB gzip, below the 120 kB gzip budget. Main CSS is 59.44 kB raw and 12.91 kB gzip. Background preparation also downloads the local game files, approximately 7.82 MB before compression, plus restaurant images and public data.

To test, open a restaurant online, wait for the ready message, turn off the browser connection, and reopen its visited NFC URL. Open the menu and games. Reconnect to refresh the saved content.

Playwright covered offline game launches, restaurant reopening, trivia practice, NFC navigation and the digital menu using a local Worker and mocked public restaurant data.

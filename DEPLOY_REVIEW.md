# Put the prototype online for team review (Render, free plan)

This publishes a **separate, clean copy** of the prototype behind one shared password. It contains only invented demo data. It cannot see or change the data on your own computer, because the package holds no local database, no keys and no uploads.

**Status of this guide:** the app, the password gate and the package were tested on the build machine. The Docker build and the live Render site were NOT tested, because that machine has no Docker or hosting account. The site is not live until you finish the steps below and open the link yourself.

## What you need
- A free GitHub account (github.com) and a free Render account (render.com). Sign up to Render with the same GitHub account.
- About 20 minutes the first time.
- A password for reviewers. Pick one you do not use anywhere else. Send it to reviewers in a different message from the link.

## Step 1. Make the clean package
Use the ready-made `Internship_System_Review_V1_12.zip`, or build it yourself: `python build_review_package.py review_package`. Unzip it. It has about 100 files.

## Step 2. Upload it to GitHub
1. On github.com click **+** (top right), **New repository**. Name it `aurak-internship-review`. Choose **Private**. Click **Create repository**.
2. Click **uploading an existing file**.
3. Open the unzipped folder. Select everything **except the `static` folder** and drag it into the page. Click **Commit changes**.
4. Click **Add file > Upload files** again and drag the **`static` folder itself** into the page. GitHub keeps the folder structure when you drag a folder. Click **Commit changes**. (GitHub's web page accepts up to 100 files per upload, which is why this is split in two. If it still complains, the free **GitHub Desktop** app uploads a whole folder in one go.)
5. Check that the repository shows `Dockerfile`, `render.yaml`, `review_server.py` and a `static` folder with the sub-folders `accreditations` and `partner-logos`.

## Step 3. Create the site on Render
1. On render.com click **New +** then **Web Service**. Connect GitHub and choose `aurak-internship-review`.
2. Set **Language/Runtime** to **Docker** and **Instance type** to **Free**. Leave the build and start commands empty (the Dockerfile has them).
3. Under **Environment Variables** add a variable named `REVIEW_PASSWORD` with the password you picked.
4. Set **Health Check Path** to `/healthz`. Click **Create Web Service**.
5. Wait for the log to say the service is live (first build takes several minutes). Render shows the link at the top, like `https://aurak-internship-review.onrender.com`.

## Step 4. Open and check the link
Open the link. Your browser asks for a user name and password. Use any user name (for example `reviewer`) and your `REVIEW_PASSWORD`. You should see a dark banner: "Prototype for team review. Invented demo data only. Role switching and single sign-on are simulated." If you see the banner and the role chooser, it works. Try **ARISE Manager** then **Program Configuration**.

Without the password, or with a wrong one, the site shows only "Review password required." If `REVIEW_PASSWORD` is empty the site refuses everyone.

## Opening the site without a password

To let anyone with the link open the site, add a second environment variable `REVIEW_OPEN` with the value `yes`, and save. The service restarts and the browser no longer asks for a user name or password. The prototype banner still appears.

This has to be asked for on purpose. Deleting `REVIEW_PASSWORD` does not open the site: with no password and no `REVIEW_OPEN`, the gate refuses everyone, so a deleted setting can never leave the review open by accident.

While the site is open, anyone who has or guesses the address can read it, including search engines that find the link somewhere. It holds invented records only and shows a prototype banner, but it does carry AURAK naming and wording, so confirm with the university before leaving it open for long. To close it again, set `REVIEW_OPEN` to `no` or delete the variable, and keep `REVIEW_PASSWORD` set.

## Reset the demo data
Click the **(i)** button at the top right of the page, then **Reset demo data...**. This restores the four starting students and discards every edit. Restarting the service does the same.

## Take the site offline
In Render open the service, then **Settings**, scroll to the bottom and choose **Suspend Service** (can be resumed later) or **Delete Web Service** (permanent). To change the password, edit `REVIEW_PASSWORD` under **Environment** and save; the site restarts. To open or close the password prompt, add or remove `REVIEW_OPEN` as described above.

## What survives a restart
Nothing. On the free plan the filesystem is erased whenever the service restarts, redeploys or goes to sleep, so the demo database, the sample uploads and any setup drafts return to the starting state. Render's free plan also puts the service to sleep after 15 minutes without visits; the first visit afterwards takes about a minute to wake it. Tell reviewers to expect this, and to finish a review session in one sitting. Keeping data would need a paid plan with a persistent disk, and real data should not go on this site in any case.

## Safety notes
- The password is shared and basic. It keeps casual visitors out. It is not single sign-on, and role switching inside the site is simulated, so anyone with the password can act as any role.
- Never upload real student or employer data to this site.
- Source for these Render facts: Render's documentation on free web services (render.com/docs/free).

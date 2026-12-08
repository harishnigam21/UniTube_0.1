# UniTube

UniTube is a video platform with a Next.js and TypeScript frontend and an Express and TypeScript API.

## API sessions and deployment

The frontend renews expired access tokens through `GET /refresh` and retries the interrupted request once. Express uses 15-minute access tokens and a seven-day HttpOnly refresh cookie. `POST /logout` invalidates the session and its access tokens. Existing signed refresh cookies can still renew.

Set `NODE_ENV=production` behind HTTPS for secure cookies. If the frontend and API are on different sites and require cross-site cookies, set `AUTH_COOKIE_SAME_SITE=none` and configure `FRONTEND_HOST` with the exact frontend origin. Prefer same-site deployment where possible. Use ingress rate limits for sign-in, registration, and uploads. The API exposes `GET /health/ready` for MongoDB readiness checks.

The feed and channel queries use compound indexes declared in the models. Apply indexes before directing production traffic to the new release if automatic index creation is disabled. Existing databases may retain the old `users.password_1` unique index. Review and drop that specific legacy index through your normal database migration process.

Run `npm test` separately in `backend` and `frontend` for session and retry regression tests.

For a frontend behind a reverse proxy, set `FRONTEND_ORIGIN` in the **frontend server** environment to the public URL origin, such as `https://unitube.example.com`. Next.js uses it for same-origin API requests and secure access cookies even when the upstream connection uses HTTP. Express separately uses `FRONTEND_HOST` for its CORS allowlist.

## Account verification and recovery

1. Enable Phone and Google providers in the same Firebase project. Configure the web app's authorized domains, the Phone provider's SMS regions and billing. Use an authorized HTTPS dev or staging host to test real SMS. Firebase does not support `localhost` as a hosted domain for web phone auth. The form currently accepts Indian mobile numbers and sends them as `+91` E.164 numbers. See [Firebase phone sign-in](https://firebase.google.com/docs/auth/web/phone-auth) and [Firebase Google sign-in](https://firebase.google.com/docs/auth/web/google-signin).
2. Add the Firebase web app settings to the frontend environment using the names in `frontend/.env.example`. Give the API the same `FIREBASE_PROJECT_ID` with Application Default Credentials or a service account through `FIREBASE_SERVICE_ACCOUNT_JSON`. Keep service credentials server-side. See [Firebase Admin setup](https://firebase.google.com/docs/admin/setup).
3. Set `RESEND_API_KEY`, `AUTH_EMAIL_FROM` (a sender on your verified Resend domain), and an independent random `EMAIL_OTP_SECRET` on the backend. Resend sends signup and legacy recovery codes. See [Resend email setup](https://resend.com/docs/api-reference/emails/send-email).
4. Restart both apps. Apply rate limits at the ingress for `/api/auth/email_code`, `/api/auth/forgot_password`, `/api/auth/register` and `/api/auth/google_login` and their Express paths. MongoDB stores email code digests with a ten-minute expiry, a resend cooldown and an attempt limit.

Password registration requires both a mobile and an email code. Google registration uses Google's verified email, asks for missing profile details and verifies the mobile number before creating a UniTube session. Existing password accounts can link a matching Google address after confirming their UniTube password. Password recovery uses SMS for accounts with a stored mobile number and email OTP for legacy accounts with no number. A successful reset invalidates the prior UniTube session.

## Background video processing

Set `PROJECT_NAME=UniTube` and `REDIS_URL=redis://localhost:6379` in `backend/.env` to enable the BullMQ queue. Every queue key and event stream uses the project prefix, for example `UniTube:video-processing:wait`. Pick a distinct project name for each environment sharing Redis.

Build and run the API, then run `npm run worker` in a separate terminal from `backend`. The API and worker need the same Redis, MongoDB, and shared `backend/uploads` directory. Use persistent Redis with the `noeviction` policy. When Redis is unset, uploads are processed inline.

Uploads return a job ID while processing. The app receives updates through `/ws/video-jobs` and falls back to polling if the connection is unavailable. If the API is behind a reverse proxy, forward WebSocket upgrades on this path.

## Run locally

Use Node.js 24.12 or newer for the Firebase SDK dependencies. Install dependencies with `npm ci` in each of the `backend` and `frontend` directories.

1. Copy `backend/.env.example` to `backend/.env`. Set your MongoDB connection string and use separate random secrets for the two JWT keys. MongoDB must support transactions. Use a replica set or MongoDB Atlas.
2. Start the API with `npm run dev` from `backend`. Express defaults to port 5003.
3. Start Next.js with `npm run dev` from `frontend` and open http://localhost:3000. If your API runs on a different address, copy `frontend/.env.example` to `frontend/.env.local` and set `NEXT_PUBLIC_BACKEND_HOST`. Set `FRONTEND_HOST` in the backend to the exact browser origin for credentialed requests.
4. For production, run `npm run build` and then `npm start` from each directory.

Express creates `backend/uploads` on startup. Keep the existing uploads folder when migrating a database with media records.

# 🖥️ Frontend Overview

This project has a frontend application deployed and accessible here:
🔗 https://unitube.harishnigam.cloud/

Unitube is a YouTube-style video platform where users can:

- Sign up and log in
- View a feed of video posts
- Create and delete their own channels
- Create, update, and delete their own posts
- Upload videos with thumbnails
- Like / dislike videos
- Subscribe to channels
- Comment and reply to comments
- Like / dislike comments

📌 How the Frontend Works

1. Authentication
   1.1 Users first register or log in.
   1.2 On successful login, the frontend stores a JWT token locally (e.g., in Local Storage or memory).
   1.3 Subsequent API requests send the token in the request header:
   1.4 Authorization: Bearer <token>
   1.5 Feed & Pagination
   1.6 The homepage shows a list of posts (videos).
   1.7 Feed uses cursor-based pagination.
   1.8 First load: /posts?limit=5
   1.9 Next loads: /posts?cursor=<nextCursor>&limit=5
   1.10 Select Load more to request the next page.

2. Channel Features
   2.1 Users can create a channel (with banner and picture images).
   2.2 Each channel has a unique handler like @mychannel.
   2.3 Channels display their posts and list of subscribers.
   2.4 Post Upload
   2.5 When uploading posts, the frontend uses multipart form data (file uploads).
   2.6 The API stores thumbnails and video files in the backend uploads/ folder, which frontend displays via its URLs.

3. Interactions
   3.1 Like / dislike buttons toggle reactions.
   3.2 Subscribing to channels shows user subscriptions.
   3.3 Comment sections show nested replies.
   3.4 Comments
   3.5 Comments are shown in a nested tree structure.
   3.6 Users can post comments and replies.
   3.7 Likes and dislikes are supported on comments too.

🧑‍💻 Frontend UI Expectations

1. Videos appear in a responsive feed.
2. Comment threads show replies nested under their parent comments.
3. Each action (like, dislike, subscribe, comment) updates the UI using optimistic UI patterns — displaying updates instantly, then syncing with the server.
   4.Cursor pagination should show a “load more” or auto-scroll to fetch more posts.

# 🖥️ Backend Overview

📌 Multer Uploads Note
NOTE : This project uses multer for file uploads (thumbnail, channelPicture, channelBanner, videoURL etc.).
All uploaded files are stored inside an uploads/ folder at the root of backend project.
⚠️ I am not including the uploads/ folder in this submission (to keep repo clean).
✅ If you want to see existing uploaded images/videos properly, download the uploads folder, and place it in your backend root like:
backend/uploads/
Folder name must be exactly: uploads

📌 API calls
NOTE : ID will be generated from mongoDB, so the routes that require ID, while testing you have to provide it after listing resources like GET all posts/channels/comments etc.
and token format at header => Authorization : Bearer <token>
Base URL (Live) : https://api.unitube.harishnigam.cloud/

------------------------------AUTH----------------------------------

1. Register new User
   method : POST
   route : /register
   live link : https://api.unitube.harishnigam.cloud/register
   requirement : body object should include firstname,middlename(optional),lastname,gender,dob,email,mobileno,password,cnfPassword

2. Log In User
   method : POST
   route : /login
   live link : https://api.unitube.harishnigam.cloud/login
   requirement : body object should include email,password

3. Forgot Password
   method : POST
   route : /forgot_password
   live link : https://api.unitube.harishnigam.cloud/forgot_password

4. Refresh Token
   method : GET
   route : /refresh
   live link : https://api.unitube.harishnigam.cloud/refresh

5. Logout
   method : GET
   route : /logout
   live link : https://api.unitube.harishnigam.cloud/logout

------------------------------CHANNEL----------------------------------

6. Get My Channels
   method : GET
   route : /my_channels
   live link : https://api.unitube.harishnigam.cloud/my_channels
   requirement : token at header with key name 'Authorization'

7. Get Channel by Handler
   method : GET
   route : /channel/:handler
   live link : https://api.unitube.harishnigam.cloud/channel/:handler
   requirement : token at header with key name 'Authorization'
   example : /channel/@mychannel

8. Create Channel
   method : POST
   route : /create_channel
   live link : https://api.unitube.harishnigam.cloud/create_channel
   requirement : token at header with key name 'Authorization'
   upload type : multipart/form-data
   required files : channelPicture (file), channelBanner (file)
   required body fields : channelName, channelHandler, description(optional)

9. Update Channel
   method : PATCH
   route : /update_channel/:id
   live link : https://api.unitube.harishnigam.cloud/update_channel/:id
   requirement : token at header with key name 'Authorization'
   note : send only fields you want to update (channelName, channelBanner, channelPicture, description)

10. Delete Channel
    method : DELETE
    route : /delete_channel/:id
    live link : https://api.unitube.harishnigam.cloud/delete_channel/:id
    requirement : token at header with key name 'Authorization'

11. Subscribe / Unsubscribe Channel (Toggle)
    method : PATCH
    route : /new_subscriber/:id
    live link : https://api.unitube.harishnigam.cloud/new_subscriber/:id
    requirement : token at header with key name 'Authorization'

12. Validate Channel Handler
    method : GET
    route : /validatehandler/:handler
    live link : https://api.unitube.harishnigam.cloud/validatehandler/:handler
    requirement : token at header with key name 'Authorization'

------------------------------POST----------------------------------

13. Create Post
    method : POST
    route : /create_post
    live link : https://api.unitube.harishnigam.cloud/create_post
    requirement : token at header with key name 'Authorization'
    upload type : multipart/form-data
    required files : thumbnail (file), videoURL (file)
    required body fields : channel_id,title,type,category,tags,description(optional),details(JSON string)

14. Get Post by ID
    method : GET
    route : /post/:id
    live link : https://api.unitube.harishnigam.cloud/post/:id
    requirement : token at header with key name 'Authorization'

15. Update Post
    method : PATCH
    route : /post/:id
    live link : https://api.unitube.harishnigam.cloud/post/:id
    requirement : token at header with key name 'Authorization'
    upload type : multipart/form-data (optional thumbnail)
    note : send only fields you want to update (category,tags,description,details,thumbnail)

16. Delete Post
    method : DELETE
    route : /post/:id
    live link : https://api.unitube.harishnigam.cloud/post/:id
    requirement : token at header with key name 'Authorization'

17. Get More Posts (Feed Pagination)
    method : GET
    route : /posts
    live link : https://api.unitube.harishnigam.cloud/posts
    requirement : token at header with key name 'Authorization'
    Query parameters include cursor, limit (maximum 10), category, type, and q for search.
    example : /posts?limit=10
    /posts?type=video&category=travel&q=mountains&limit=10

------------------------------POST INTERACTIONS----------------------------------

18. Like / Unlike Post (Toggle)
    method : PATCH
    route : /like/:id
    live link : https://api.unitube.harishnigam.cloud/like/:id
    requirement : token at header with key name 'Authorization'

19. Dislike / Undislike Post (Toggle)
    method : PATCH
    route : /dislike/:id
    live link : https://api.unitube.harishnigam.cloud/dislike/:id
    requirement : token at header with key name 'Authorization'

------------------------------COMMENTS----------------------------------

20. Get All Comments of a Post
    method : GET
    route : /comment/:id
    live link : https://api.unitube.harishnigam.cloud/comment/:id
    requirement : token at header with key name 'Authorization'
    note : here :id is post_id

21. Create Comment
    method : POST
    route : /comment/:id
    live link : https://api.unitube.harishnigam.cloud/comment/:id
    requirement : token at header with key name 'Authorization'
    body fields : commentText, parent_id(optional)
    note : here :id is post_id

22. Update Comment
    method : PATCH
    route : /comment/:id
    live link : https://api.unitube.harishnigam.cloud/comment/:id
    requirement : token at header with key name 'Authorization'

23. Delete Comment
    method : DELETE
    route : /comment/:id
    live link : https://api.unitube.harishnigam.cloud/comment/:id
    requirement : token at header with key name 'Authorization'

------------------------------COMMENT INTERACTIONS----------------------------------

24. Like / Unlike Comment (Toggle)
    method : PATCH
    route : /clike/:id
    live link : https://api.unitube.harishnigam.cloud/clike/:id
    requirement : token at header with key name 'Authorization'

25. Dislike / Undislike Comment (Toggle)
    method : PATCH
    route : /cdislike/:id
    live link : https://api.unitube.harishnigam.cloud/cdislike/:id
    requirement : token at header with key name 'Authorization'

# Some Changes I have done

📌 Clarification About “Username”

1. User authentication is implemented using Email + Password (standard industry approach).
2. For public identity (username-like feature), the project uses Channel Handler:
3. Example: @mychannel
4. It is unique and validated via: GET /validatehandler/:handler
5. Channel data can be fetched using: GET /channel/:handler
   So “username” is covered in the form of channelHandler, not as a separate user.username.

📌 Clarification About “fetch any information from that channel.”
I have implemented channel information fetching using GET /channel/:handler, which returns the channel’s public details such as name, handler, banner, picture, description, and subscriber count.

# TODO

1. Till Now all project requirement has been completed fully.
2. Each important route is protected as per project requirement, but in future I am going to unprotect route like get channel basic info, get posts and get detail post. So that guest user can able to use this app
3. Completion:
   3.1 as per requirement : 100%.
   3.2 as per App : 45 %
   3.2.1 Remaining
   a. Streaming post partially, changing quality of posts,speed.
   b. With the help of user search history, views, giving them recommend post, interest post.
   c. Currently working on algorithm for view updation that view only increment per user no duplicates and only increment when user watch 25% of post.

# Submission Link :

Live : https://unitube.harishnigam.cloud
Github : https://github.com/harishnigam21/UniTube

# My Learning on this Project

1. Mongoose Transaction
2. Mongoose Aggregation

# Final Note

Currently their is no functionality of views incrementing, I am working on algorithm that not allowed increment when view repeat and only increment view when 25% of that post watched

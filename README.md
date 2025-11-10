# Image Text Editor

A production-ready web application for AI-powered image text editing. Upload images, detect text regions with OCR, edit text and styling, and download high-quality results powered by Google Cloud Vision and Gemini 2.5 Flash Image.

## Features

- 🔍 **Automatic Text Detection** - Google Cloud Vision API for accurate OCR
- ✏️ **Rich Text Editing** - Edit text content, fonts, colors, sizes, and alignment
- 🎨 **Style Matching** - Automatic detection of font styles, colors, and attributes
- 🤖 **AI Rendering** - Gemini 2.5 Flash Image for photorealistic text replacement
- 📊 **Before/After Comparison** - Interactive slider to compare original and edited images
- 💾 **Project History** - Save and manage multiple editing projects
- 🔐 **Authentication** - Secure access with Supabase Auth
- 📈 **Quota Management** - Free and Pro plans with usage tracking

## Tech Stack

- **Frontend**: Next.js 14 (App Router), TypeScript, TailwindCSS
- **Backend**: Next.js API Routes (Edge & Node.js runtimes)
- **Database**: Supabase (PostgreSQL)
- **Storage**: Supabase Storage
- **Authentication**: Supabase Auth
- **OCR**: Google Cloud Vision API
- **AI Rendering**: Vertex AI (Gemini 2.5 Flash Image)
- **UI Components**: Lucide Icons, React Hot Toast, React Colorful

## Prerequisites

- Node.js 18+ and npm 9+
- Supabase account and project
- Google Cloud Platform account with:
  - Vision API enabled
  - Vertex AI API enabled
  - Service account with appropriate permissions

## Setup Instructions

### 1. Clone and Install

```bash
git clone <repository-url>
cd image-text-editor
npm install
```

### 2. Supabase Setup

1. Create a new Supabase project at [supabase.com](https://supabase.com)
2. Go to **Settings > API** and copy:
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
   - Anon/Public key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - Service role key → `SUPABASE_SERVICE_ROLE_KEY`

3. **Run Database Migrations**:
   - Go to **SQL Editor** in Supabase dashboard
   - Copy contents of `db/migrations.sql`
   - Execute the SQL

4. **Create Storage Buckets**:
   - Go to **Storage** in Supabase dashboard
   - Create bucket: `uploads` (set to **private**)
   - Create bucket: `outputs` (set to **private**)
   - Configure bucket policies (see migrations.sql comments)

### 3. Google Cloud Setup

#### Enable Required APIs

1. Go to [Google Cloud Console](https://console.cloud.google.com)
2. Create or select a project
3. Enable the following APIs:
   - Cloud Vision API
   - Vertex AI API

#### Create Service Account

1. Go to **IAM & Admin > Service Accounts**
2. Click **Create Service Account**
3. Add roles:
   - `Cloud Vision AI Service Agent`
   - `Vertex AI User`
4. Create and download JSON key
5. Save as `service-account.json` in project root (DO NOT commit)

### 4. Environment Configuration

Create `.env.local` file in the project root:

```bash
cp .env.local.example .env.local
```

Fill in the values:

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key-here

# Google Cloud
GOOGLE_PROJECT_ID=your-gcp-project-id
GOOGLE_APPLICATION_CREDENTIALS=./service-account.json
GOOGLE_VISION_LOCATION=us

# Vertex AI
VERTEX_PROJECT_ID=your-gcp-project-id
VERTEX_LOCATION=us-central1
VERTEX_GEMINI_IMAGE_MODEL=gemini-2.5-flash-image

# App Configuration
NEXT_PUBLIC_APP_URL=http://localhost:3000
NODE_ENV=development

# Rate Limiting
MAX_FREE_RENDERS_PER_MONTH=5
MAX_PRO_RENDERS_PER_MONTH=1000
```

**Alternative: Base64 Credentials**

For deployment platforms, you can use base64-encoded credentials:

```bash
# Encode your service account JSON
cat service-account.json | base64 > credentials-base64.txt

# Then set in .env.local
GOOGLE_APPLICATION_CREDENTIALS_JSON=<paste-base64-here>
```

### 5. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### 6. Build for Production

```bash
npm run build
npm start
```

## Project Structure

```
image-text-editor/
├── app/
│   ├── api/                    # API routes
│   │   ├── uploadImage/
│   │   ├── detectRegions/
│   │   ├── getRegions/
│   │   ├── updateRegion/
│   │   ├── renderProject/
│   │   ├── downloadProject/
│   │   └── batchRender/
│   ├── project/[id]/          # Editor page
│   ├── history/               # Project history
│   ├── layout.tsx             # Root layout
│   ├── page.tsx               # Landing page
│   └── globals.css            # Global styles
├── components/
│   ├── ImageCanvas.tsx        # Canvas with region overlays
│   ├── RegionList.tsx         # List of text regions
│   ├── StyleControls.tsx      # Font/color/size controls
│   └── BeforeAfterToggle.tsx  # Before/after comparison
├── lib/
│   ├── api.ts                 # API response helpers
│   ├── env.ts                 # Environment validation
│   ├── geminiImage.ts         # Gemini rendering client
│   ├── masks.ts               # Image masking utilities
│   ├── quota.ts               # Quota management
│   ├── storage.ts             # Supabase storage helpers
│   ├── style.ts               # Style detection
│   ├── supabase.ts            # Supabase client
│   └── vision.ts              # Google Vision client
├── db/
│   └── migrations.sql         # Database schema
├── .env.local.example         # Environment template
├── package.json
├── tsconfig.json
├── tailwind.config.ts
└── README.md
```

## Usage Guide

### 1. Upload Image

- Sign in with Google OAuth
- Drag and drop an image or click to browse
- Supported formats: JPEG, PNG, WebP, GIF (max 10MB)

### 2. Detect Text

- Text detection starts automatically after upload
- Click "Re-detect" to scan again with different settings
- Low-confidence regions are highlighted in orange

### 3. Edit Text & Style

- Click on a region in the canvas or list to select it
- Edit text in the textarea
- Adjust font family, size, color, alignment using style controls
- Changes are saved automatically

### 4. Render

- Click "Render" to generate the edited image
- AI processes the image and applies all text changes
- Progress is shown with a toast notification

### 5. Download

- Click "Download" to save the edited image
- Use "Show Comparison" to see before/after with interactive slider

## API Endpoints

### `POST /api/uploadImage`
Upload an image and create a new project.

**Request**: `multipart/form-data` with `file` field
**Response**: `{ ok: true, data: { project_id, image_url, storage_path } }`

### `POST /api/detectRegions`
Detect text regions using Google Cloud Vision.

**Request**: `{ project_id, image_url }`
**Response**: `{ ok: true, data: { regions, region_count } }`

### `GET /api/getRegions?project_id=<id>`
Get all regions for a project.

**Response**: `{ ok: true, data: { regions } }`

### `POST /api/updateRegion`
Update text or style for a region.

**Request**: `{ project_id, region_id, edited_text?, style_attributes? }`
**Response**: `{ ok: true, data: { region } }`

### `POST /api/renderProject`
Render the edited image with Gemini.

**Request**: `{ project_id }`
**Response**: `{ ok: true, data: { output_url, render_duration_ms } }`

### `GET /api/downloadProject?project_id=<id>`
Get download URLs for rendered images.

**Response**: `{ ok: true, data: { output_images } }`

### `POST /api/batchRender` (Pro only)
Apply changes to multiple regions at once.

**Request**: `{ project_id, apply: { text?, style_attributes? }, scope: 'all'|'selected', region_ids? }`
**Response**: `{ ok: true, data: { updated_count } }`

## Error Handling

All API routes return standardized error responses:

```json
{
  "ok": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable error message",
    "hint": "Optional suggestion for fixing the error"
  }
}
```

Common error codes:
- `UNAUTHORIZED` - Authentication required
- `QUOTA_EXCEEDED` - Render limit reached
- `INVALID_FILE` - Invalid image file
- `OCR_FAILED` - Text detection failed
- `RENDER_FAILED` - Image rendering failed

## Rate Limits & Quotas

### Free Plan
- 5 renders per month
- Single image editing
- Full feature access

### Pro Plan
- 1000 renders per month
- Batch operations
- Priority rendering

Quotas reset monthly. Upgrade functionality can be added via Stripe integration.

## Mock Mode

If Google Cloud credentials are not configured, the app will run in **mock mode**:

- Vision API returns dummy text regions
- Gemini rendering adds a watermark overlay instead of real AI processing
- Useful for development and testing without API costs

## Cost Estimates

### Google Cloud Vision (OCR)
- ~$1.50 per 1,000 images
- First 1,000 images/month free

### Vertex AI (Gemini 2.5 Flash Image)
- Pricing varies by region and usage
- Approximately $0.01-0.05 per image render
- Check [Vertex AI Pricing](https://cloud.google.com/vertex-ai/pricing)

### Supabase
- Free tier: 500MB storage, 2GB bandwidth
- Pro: $25/month for 8GB storage, 50GB bandwidth

## Performance Targets

- **Upload**: < 2 seconds
- **OCR Detection**: < 3 seconds (mock: instant)
- **Render**: < 12 seconds (mock: < 2 seconds)
- **Total Workflow**: < 20 seconds end-to-end

## Known Limitations

1. **Single Page**: PDF support limited to first page in v1
2. **Font Matching**: Automatic font detection is approximate; manual override recommended for best results
3. **Complex Layouts**: Rotated or perspective text may require manual bounding box adjustment
4. **Batch Rendering**: Limited to Pro users
5. **Real-time Collaboration**: Not supported in v1

## Troubleshooting

### "Environment validation failed"
- Check that all required env vars are set in `.env.local`
- Verify Supabase URL and keys are correct
- Ensure Google Cloud credentials file exists

### "Vision API not configured"
- Verify `GOOGLE_PROJECT_ID` is set
- Check service account has Vision API permissions
- Ensure Vision API is enabled in GCP

### "Render failed"
- Check Vertex AI API is enabled
- Verify service account has Vertex AI User role
- Check quota limits in GCP console

### "Upload failed"
- Ensure Supabase storage buckets exist
- Check bucket policies allow authenticated uploads
- Verify file size is under 10MB

## Development

### Type Checking
```bash
npm run type-check
```

### Linting
```bash
npm run lint
```

### Database Migrations
Apply new migrations in Supabase SQL Editor. Always backup before applying.

## Deployment

### Vercel (Recommended)
1. Push code to GitHub
2. Import project in Vercel
3. Add environment variables
4. Deploy

**Note**: For `GOOGLE_APPLICATION_CREDENTIALS`, use base64-encoded JSON in `GOOGLE_APPLICATION_CREDENTIALS_JSON`.

### Other Platforms
- Ensure Node.js 18+ runtime
- Set all environment variables
- Build command: `npm run build`
- Start command: `npm start`

## Security

- All API routes check authentication
- Row-level security (RLS) enabled on all tables
- Storage buckets use private access with signed URLs
- Service role key only used in server-side code
- Input validation on all endpoints

## Future Enhancements

- [ ] Multi-page PDF support
- [ ] Manual bounding box adjustment
- [ ] Font library with custom uploads
- [ ] Bulk project operations
- [ ] Export as PSD/vector formats
- [ ] API key for programmatic access
- [ ] Webhook notifications
- [ ] Collaborative editing
- [ ] Mobile app

## License

MIT License - See LICENSE file for details

## Support

For issues, questions, or contributions:
- Open an issue on GitHub
- Check existing issues for solutions
- Review error messages and hints in API responses

## Credits

Built with:
- [Next.js](https://nextjs.org/)
- [Supabase](https://supabase.com/)
- [Google Cloud Vision](https://cloud.google.com/vision)
- [Vertex AI](https://cloud.google.com/vertex-ai)
- [TailwindCSS](https://tailwindcss.com/)

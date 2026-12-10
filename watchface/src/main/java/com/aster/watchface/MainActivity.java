package com.aster.watchface;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ImageDecoder;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.util.Size;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.Random;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Pick a photo, frame it for the Redmi Watch 6, and hand the generated face to Gadgetbridge. */
public class MainActivity extends Activity {
    private static final int PICK_PHOTO = 1;
    private static final String[] GADGETBRIDGE = {
            "nodomain.freeyourgadget.gadgetbridge",
            "nodomain.freeyourgadget.gadgetbridge.nightly",
            "nodomain.freeyourgadget.gadgetbridge.nightly_nopebble",
            "com.espruino.gadgetbridge.banglejs",
    };
    private static final String GADGETBRIDGE_DOWNLOAD = "https://f-droid.org/packages/nodomain.freeyourgadget.gadgetbridge/";
    private static final String PAIRING_GUIDE = "https://gadgetbridge.org/basics/pairing/huami-xiaomi-server/";
    private static final String GUIDE = "처음 한 번만 준비하세요\n"
            + "1. 무료 앱 Gadgetbridge(0.94.0 이상)를 설치합니다.\n"
            + "2. Mi Fitness에서 워치의 인증 키를 얻어 Gadgetbridge에 워치를 추가합니다. 방법은 아래 버튼에 있습니다.\n"
            + "3. Gadgetbridge에 워치가 '연결됨'으로 보이면 준비가 끝납니다.\n\n"
            + "설치: 사진을 고르고 '워치에 설치'를 누른 뒤, 열린 Gadgetbridge 화면에서 '설치'를 누르세요.\n"
            + "워치 화면이 이상하면 워치에서 다른 워치페이스를 고르면 원래대로 돌아갑니다.";

    // Clock cells on the 432x514 screen: hour tens, hour ones, colon, minute tens, minute ones
    private static final int[] DIGIT_X = {82, 142, 230, 290};
    private static final int CLOCK_Y = 56, CLOCK_H = 96, DIGIT_W = 60, COLON_X = 202, COLON_W = 28;
    private static final int PREVIEW_W = 259, PREVIEW_H = 308; // the preview size Gadgetbridge knows for this watch
    private static final int[] SHOWN = {1, 0, 0, 8}; // time drawn in previews

    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Random random = new Random();
    private final Bitmap[] digits = new Bitmap[10];
    private Bitmap colon;
    private CropView crop;
    private Button install;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Paint paint = clockPaint();
        for (int d = 0; d < 10; d++) digits[d] = glyph(paint, String.valueOf(d), DIGIT_W);
        colon = glyph(paint, ":", COLON_W);

        LinearLayout column = new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        column.setGravity(Gravity.CENTER_HORIZONTAL);
        int pad = dp(20);
        column.setPadding(pad, pad, pad, pad);
        column.addView(text("충전 케이블에는 데이터 선이 없어서 워치페이스는 블루투스로 보냅니다. 블루투스 전송은 Gadgetbridge가 맡습니다."));
        column.addView(button("사진 고르기", v -> pickPhoto()));
        crop = new CropView(this);
        crop.setContentDescription("워치 화면 미리보기. 끌어서 사진 위치를 맞춥니다.");
        column.addView(crop);
        column.addView(text("사진을 끌어서 보일 부분을 고르세요."));
        install = button("워치에 설치", v -> install());
        install.setEnabled(false);
        column.addView(install);
        column.addView(text(GUIDE));
        column.addView(button("Gadgetbridge 받기 (F-Droid)", v -> open(GADGETBRIDGE_DOWNLOAD)));
        column.addView(button("인증 키 받는 법 · 워치 연결 방법", v -> open(PAIRING_GUIDE)));

        ScrollView scroll = new ScrollView(this);
        scroll.setFitsSystemWindows(true); // Android 15 draws apps behind the navigation bar
        scroll.addView(column);
        setContentView(scroll);
    }

    @Override
    protected void onDestroy() {
        worker.shutdownNow();
        super.onDestroy();
    }

    private void pickPhoto() {
        try {
            startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).setType("image/*")
                    .addCategory(Intent.CATEGORY_OPENABLE), PICK_PHOTO);
        } catch (ActivityNotFoundException e) {
            toast("사진을 고를 앱이 없습니다.");
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode != PICK_PHOTO || resultCode != RESULT_OK || data == null || data.getData() == null) return;
        Uri uri = data.getData();
        worker.execute(() -> {
            try {
                Bitmap photo = decodeCovering(uri);
                runOnUiThread(() -> {
                    crop.setPhoto(photo);
                    install.setEnabled(true);
                });
            } catch (IOException | RuntimeException | OutOfMemoryError e) {
                toast("사진을 열 수 없습니다: " + e.getMessage());
            }
        });
    }

    /** Decodes the photo, EXIF rotation applied, at the smallest size that still covers the watch screen. */
    private Bitmap decodeCovering(Uri uri) throws IOException {
        return ImageDecoder.decodeBitmap(ImageDecoder.createSource(getContentResolver(), uri), (decoder, info, source) -> {
            Size size = info.getSize();
            float scale = Math.max(FaceBinary.WIDTH / (float) size.getWidth(), FaceBinary.HEIGHT / (float) size.getHeight());
            int w = Math.max(FaceBinary.WIDTH, Math.round(size.getWidth() * scale));
            int h = Math.max(FaceBinary.HEIGHT, Math.round(size.getHeight() * scale));
            if ((long) w * h > 8_000_000) throw new IllegalArgumentException("너무 길쭉한 사진입니다.");
            decoder.setTargetSize(w, h);
            decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE); // drawn on software canvases below
        });
    }

    private void install() {
        Bitmap background = crop.background();
        install.setEnabled(false);
        worker.execute(() -> {
            try {
                File face = writeFace(background);
                runOnUiThread(() -> send(face));
            } catch (IOException | RuntimeException e) {
                toast("워치페이스를 만들지 못했습니다: " + e.getMessage());
            }
            runOnUiThread(() -> install.setEnabled(true));
        });
    }

    private File writeFace(Bitmap background) throws IOException {
        Bitmap preview = Bitmap.createBitmap(PREVIEW_W, PREVIEW_H, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(preview);
        canvas.drawBitmap(background, null, new RectF(0, 0, PREVIEW_W, PREVIEW_H), new Paint(Paint.FILTER_BITMAP_FLAG));
        drawClock(canvas, PREVIEW_W / (float) FaceBinary.WIDTH, PREVIEW_H / (float) FaceBinary.HEIGHT);

        FaceBinary.Img[] digitImgs = new FaceBinary.Img[10];
        for (int d = 0; d < 10; d++) digitImgs[d] = img(digits[d]);
        String id = String.valueOf(100_000_000 + random.nextInt(900_000_000));
        byte[] face = FaceBinary.build(id, "Photo " + id.substring(5), img(background), img(colon), digitImgs,
                img(preview), DIGIT_X, CLOCK_Y, COLON_X, CLOCK_Y);

        File dir = FaceFileProvider.dir(this);
        File[] old = dir.listFiles();
        // shortcut: keeps only the newest face, so a Gadgetbridge install still pending for an older one fails; keep a few if that bites.
        if (old != null) for (File f : old) f.delete();
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("저장 폴더를 만들 수 없습니다.");
        File file = new File(dir, id + ".bin");
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(face);
        }
        return file;
    }

    private void send(File face) {
        Uri uri = FaceFileProvider.uriFor(face);
        Intent share = new Intent(Intent.ACTION_SEND)
                .setType("application/octet-stream")
                .putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        share.setClipData(ClipData.newRawUri(face.getName(), uri)); // keeps the read grant through the chooser
        for (String pkg : GADGETBRIDGE) {
            try {
                startActivity(new Intent(share).setPackage(pkg));
                return;
            } catch (ActivityNotFoundException notInstalled) {
                // try the next Gadgetbridge build
            }
        }
        toast("Gadgetbridge가 없습니다. 먼저 설치해 주세요.");
        startActivity(Intent.createChooser(share, "워치페이스 파일 보내기"));
    }

    /** White digits with a soft shadow so they read on any photo, as large as the cells allow. */
    private static Paint clockPaint() {
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setColor(Color.WHITE);
        paint.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        paint.setShadowLayer(4f, 0f, 2f, 0x99000000);
        paint.setTextSize(100f);
        Rect r = new Rect();
        float widest = 0, tallest = 0;
        for (int d = 0; d < 10; d++) {
            paint.getTextBounds(String.valueOf(d), 0, 1, r);
            widest = Math.max(widest, r.width());
            tallest = Math.max(tallest, r.height());
        }
        paint.setTextSize(100f * Math.min((DIGIT_W - 10) / widest, (CLOCK_H - 16) / tallest));
        return paint;
    }

    private static Bitmap glyph(Paint paint, String s, int width) {
        Bitmap b = Bitmap.createBitmap(width, CLOCK_H, Bitmap.Config.ARGB_8888);
        Rect zero = new Rect(), ink = new Rect();
        paint.getTextBounds("0", 0, 1, zero); // one baseline for every glyph so the colon lines up
        paint.getTextBounds(s, 0, s.length(), ink);
        new Canvas(b).drawText(s, (width - ink.left - ink.right) / 2f, (CLOCK_H - zero.top - zero.bottom) / 2f, paint);
        return b;
    }

    /** Draws the clock showing {@link #SHOWN}, scaled from the 432x514 layout. */
    private void drawClock(Canvas canvas, float sx, float sy) {
        Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG);
        for (int i = 0; i < 4; i++) canvas.drawBitmap(digits[SHOWN[i]], null, cell(DIGIT_X[i], DIGIT_W, sx, sy), paint);
        canvas.drawBitmap(colon, null, cell(COLON_X, COLON_W, sx, sy), paint);
    }

    private static RectF cell(int x, int w, float sx, float sy) {
        return new RectF(x * sx, CLOCK_Y * sy, (x + w) * sx, (CLOCK_Y + CLOCK_H) * sy);
    }

    private static FaceBinary.Img img(Bitmap b) {
        int[] argb = new int[b.getWidth() * b.getHeight()];
        b.getPixels(argb, 0, b.getWidth(), 0, 0, b.getWidth(), b.getHeight()); // unpremultiplied, as the watch stores it
        return new FaceBinary.Img(b.getWidth(), b.getHeight(), argb);
    }

    private void open(String url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (ActivityNotFoundException e) {
            toast(url);
        }
    }

    private void toast(String message) {
        runOnUiThread(() -> Toast.makeText(this, message, Toast.LENGTH_LONG).show());
    }

    private TextView text(String s) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(15);
        t.setPadding(0, dp(10), 0, dp(10));
        return t;
    }

    private Button button(String label, View.OnClickListener onClick) {
        Button b = new Button(this);
        b.setText(label);
        b.setOnClickListener(onClick);
        return b;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private static float clamp(float v, float max) {
        return Math.max(0, Math.min(max, v));
    }

    /** The photo cut to the watch screen with the clock on top. Dragging moves the cut. */
    private final class CropView extends View {
        private final Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG);
        private Bitmap photo; // already scaled to just cover 432x514
        private float left, top, lastX, lastY;

        CropView(Context context) {
            super(context);
        }

        void setPhoto(Bitmap bitmap) {
            photo = bitmap;
            left = (bitmap.getWidth() - FaceBinary.WIDTH) / 2f;
            top = (bitmap.getHeight() - FaceBinary.HEIGHT) / 2f;
            invalidate();
        }

        Bitmap background() {
            Bitmap out = Bitmap.createBitmap(FaceBinary.WIDTH, FaceBinary.HEIGHT, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(out);
            canvas.drawColor(Color.BLACK); // transparent photos get a black backdrop
            canvas.drawBitmap(photo, -Math.round(left), -Math.round(top), null);
            return out;
        }

        @Override
        protected void onMeasure(int widthSpec, int heightSpec) {
            int w = Math.min(MeasureSpec.getSize(widthSpec), dp(300));
            setMeasuredDimension(w, w * FaceBinary.HEIGHT / FaceBinary.WIDTH);
        }

        @Override
        protected void onDraw(Canvas canvas) {
            if (photo == null) {
                canvas.drawColor(0xFF303030);
            } else {
                int x = Math.round(left), y = Math.round(top);
                canvas.drawBitmap(photo, new Rect(x, y, x + FaceBinary.WIDTH, y + FaceBinary.HEIGHT),
                        new RectF(0, 0, getWidth(), getHeight()), paint);
            }
            float scale = getWidth() / (float) FaceBinary.WIDTH;
            drawClock(canvas, scale, scale);
        }

        @Override
        public boolean onTouchEvent(MotionEvent e) {
            if (photo == null) return false;
            if (e.getActionMasked() == MotionEvent.ACTION_DOWN) {
                getParent().requestDisallowInterceptTouchEvent(true); // the drag moves the photo, not the page
            } else if (e.getActionMasked() == MotionEvent.ACTION_MOVE) {
                float toPhoto = FaceBinary.WIDTH / (float) getWidth();
                left = clamp(left - (e.getX() - lastX) * toPhoto, photo.getWidth() - FaceBinary.WIDTH);
                top = clamp(top - (e.getY() - lastY) * toPhoto, photo.getHeight() - FaceBinary.HEIGHT);
                invalidate();
            }
            lastX = e.getX();
            lastY = e.getY();
            return true;
        }
    }
}

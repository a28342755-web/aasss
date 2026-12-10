package com.aster.watchface;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;

/**
 * Writes a Xiaomi "5A A5 34 12" watch face for the Redmi Watch 6 (432x514).
 * The layout copies what Mi Create's compiler emits, checked byte by byte against real faces:
 * uncompressed BGRA images, four single-digit time widgets, an empty AOD slot, preview last.
 */
final class FaceBinary {
    static final int WIDTH = 432;
    static final int HEIGHT = 514;

    /** ARGB_8888 pixels, row-major and unpremultiplied, as Bitmap.getPixels returns them. */
    static final class Img {
        final int w;
        final int h;
        final int[] argb;

        Img(int w, int h, int[] argb) {
            if (argb.length != w * h) throw new IllegalArgumentException("pixel count does not match size");
            this.w = w;
            this.h = h;
            this.argb = argb;
        }
    }

    private static final int HEADER = 0xA8;
    private static final int FACE_HEADER = 0x58;
    private static final int DEF = 16;
    private static final int ELEMENT = 16;
    private static final int NUMBER_WIDGET = 20;
    private static final int TYPE_ELEMENT = 0;
    private static final int TYPE_IMAGE = 2;
    private static final int TYPE_LIST = 3;
    private static final int TYPE_WIDGET = 7;
    // Data sources: hour tens, hour ones, minute tens, minute ones
    // shortcut: IDs copied from Mi Create's Mi Band 10 faces, not yet seen on a Redmi Watch 6; re-check them there if the time reads wrong.
    private static final int[] TIME_SOURCES = {0x0A11, 0x0911, 0x1211, 0x1111};

    private FaceBinary() {
    }

    /**
     * @param digits 0..9, all the same size
     * @param digitX left edges of the hour tens, hour ones, minute tens and minute ones digits
     */
    static byte[] build(String id, String name, Img background, Img colon, Img[] digits, Img preview,
                        int[] digitX, int digitY, int colonX, int colonY) {
        if (!id.matches("[1-9]\\d{8}")) throw new IllegalArgumentException("id must be 9 digits");
        if (background.w != WIDTH || background.h != HEIGHT) {
            throw new IllegalArgumentException("background must be " + WIDTH + "x" + HEIGHT);
        }
        if (digits.length != 10 || digitX.length != 4) {
            throw new IllegalArgumentException("need 10 digit images and 4 digit positions");
        }

        // Sec[0] elements, bottom to top: {type, index, x, y}
        int[][] elements = {
                {TYPE_IMAGE, 0, 0, 0},
                {TYPE_WIDGET, 0, digitX[0], digitY},
                {TYPE_WIDGET, 1, digitX[1], digitY},
                {TYPE_IMAGE, 1, colonX, colonY},
                {TYPE_WIDGET, 2, digitX[2], digitY},
                {TYPE_WIDGET, 3, digitX[3], digitY},
        };
        byte[][] images = {imageBlock(background), imageBlock(colon)};
        byte[] digitList = listBlock(digits);
        byte[] previewBlock = imageBlock(preview);

        int defs = HEADER + 2 * FACE_HEADER;
        int imageDefs = defs + elements.length * DEF;
        int listDefs = imageDefs + images.length * DEF;
        int widgetDefs = listDefs + DEF;
        int defsEnd = widgetDefs + TIME_SOURCES.length * DEF;
        int elementProps = defsEnd;
        int widgetProps = elementProps + elements.length * ELEMENT;
        int cursor = widgetProps + TIME_SOURCES.length * NUMBER_WIDGET;
        int[] imageOffsets = new int[images.length];
        for (int i = 0; i < images.length; i++) {
            imageOffsets[i] = cursor;
            cursor += images[i].length;
        }
        int listOffset = cursor;
        cursor += digitList.length;
        int previewOffset = cursor;
        cursor += previewBlock.length;

        ByteBuffer out = ByteBuffer.allocate(cursor).order(ByteOrder.LITTLE_ENDIAN);
        out.putInt(0x00, 0x1234A55A);
        out.putInt(0x10, 0x800);
        out.putShort(0x1C, (short) 2); // normal face + AOD slot
        out.putShort(0x1E, (short) 4); // AOD flag: Mi Create sets it even when the AOD slot is empty
        out.putInt(0x20, previewOffset);
        putString(out, 0x28, id.getBytes(StandardCharsets.US_ASCII), 63);
        putString(out, 0x68, name.getBytes(StandardCharsets.UTF_8), 59);

        // (count, table offset) for Sec[0..9]; empty sections point at the running cursor
        faceHeader(out, HEADER, previewOffset, new int[]{
                elements.length, defs, 0, imageDefs, images.length, imageDefs, 1, listDefs,
                0, widgetDefs, 0, widgetDefs, 0, widgetDefs, TIME_SOURCES.length, widgetDefs, 0, defsEnd, 0, defsEnd});
        int[] emptyAod = new int[20];
        for (int s = 0; s < 10; s++) emptyAod[2 * s + 1] = defsEnd;
        faceHeader(out, HEADER + FACE_HEADER, 0xFFFFFFFF, emptyAod);

        for (int i = 0; i < elements.length; i++) {
            int p = elementProps + i * ELEMENT;
            definition(out, defs + i * DEF, i, TYPE_ELEMENT, p, ELEMENT);
            out.putInt(p, elements[i][0] << 24 | elements[i][1]);
            out.putShort(p + 4, (short) elements[i][2]);
            out.putShort(p + 6, (short) elements[i][3]);
        }
        for (int i = 0; i < images.length; i++) {
            definition(out, imageDefs + i * DEF, i, TYPE_IMAGE, imageOffsets[i], images[i].length);
            out.position(imageOffsets[i]);
            out.put(images[i]);
        }
        definition(out, listDefs, 0, TYPE_LIST, listOffset, digitList.length);
        out.position(listOffset);
        out.put(digitList);
        for (int w = 0; w < TIME_SOURCES.length; w++) {
            int p = widgetProps + w * NUMBER_WIDGET;
            definition(out, widgetDefs + w * DEF, w, TYPE_WIDGET, p, NUMBER_WIDGET);
            out.put(p, (byte) (TIME_SOURCES[w] >> 8));
            out.put(p + 1, (byte) TIME_SOURCES[w]);
            out.put(p + 2, (byte) 1);    // one digit
            out.put(p + 3, (byte) 0x15); // number widget, leading zero shown, left aligned
            out.putInt(p + 8, TYPE_LIST << 24); // digit list 0
        }
        out.position(previewOffset);
        out.put(previewBlock);
        return out.array();
    }

    static byte[] imageBlock(Img img) {
        ByteBuffer b = ByteBuffer.allocate(12 + img.argb.length * 4).order(ByteOrder.LITTLE_ENDIAN);
        b.putInt(0); // format 0 = BGRA8888, uncompressed
        b.putShort((short) img.w).putShort((short) img.h).putInt(img.argb.length * 4);
        for (int p : img.argb) b.putInt(p); // little-endian ARGB is B,G,R,A in memory
        return b.array();
    }

    static byte[] listBlock(Img[] imgs) {
        Img first = imgs[0];
        int size = first.argb.length * 4;
        ByteBuffer b = ByteBuffer.allocate(12 + imgs.length * size).order(ByteOrder.LITTLE_ENDIAN);
        b.put((byte) 0).put((byte) imgs.length).putShort((short) 0);
        b.putShort((short) first.w).putShort((short) first.h).putInt(imgs.length * size);
        for (Img img : imgs) {
            if (img.w != first.w || img.h != first.h) throw new IllegalArgumentException("digit images differ in size");
            for (int p : img.argb) b.putInt(p);
        }
        return b.array();
    }

    private static void definition(ByteBuffer out, int at, int index, int type, int offset, int length) {
        out.putShort(at, (short) index);
        out.put(at + 3, (byte) type);
        out.putInt(at + 8, offset);
        out.putInt(at + 12, length);
    }

    private static void faceHeader(ByteBuffer out, int at, int previewOffset, int[] sections) {
        out.putInt(at + 4, previewOffset);
        for (int i = 0; i < sections.length; i++) out.putInt(at + 8 + 4 * i, sections[i]);
    }

    private static void putString(ByteBuffer out, int at, byte[] s, int max) {
        for (int i = 0; i < Math.min(s.length, max); i++) out.put(at + i, s[i]);
    }
}

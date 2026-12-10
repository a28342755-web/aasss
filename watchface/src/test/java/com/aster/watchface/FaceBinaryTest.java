package com.aster.watchface;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

import org.junit.Test;

public class FaceBinaryTest {
    private static FaceBinary.Img solid(int w, int h, int argb) {
        int[] p = new int[w * h];
        Arrays.fill(p, argb);
        return new FaceBinary.Img(w, h, p);
    }

    private static String cString(byte[] f, int at) {
        int end = at;
        while (f[end] != 0) end++;
        return new String(f, at, end - at, StandardCharsets.UTF_8);
    }

    private static byte[] build(String id, int[] bg) {
        FaceBinary.Img[] digits = new FaceBinary.Img[10];
        for (int d = 0; d < 10; d++) digits[d] = solid(60, 96, 0x80FFFFF0 | d);
        return FaceBinary.build(id, "Photo", new FaceBinary.Img(432, 514, bg), solid(28, 96, 0xFFFFFFFF),
                digits, solid(259, 308, 0xFF102030), new int[]{82, 142, 230, 290}, 56, 202, 56);
    }

    @Test
    public void writesAFaceTheParsersAccept() {
        int[] bg = new int[432 * 514];
        for (int i = 0; i < bg.length; i++) bg[i] = 0xFF000000 | i;
        byte[] f = build("123456789", bg);
        ByteBuffer b = ByteBuffer.wrap(f).order(ByteOrder.LITTLE_ENDIAN);

        // The checks Gadgetbridge's XiaomiFWHelper runs before it offers to install
        assertEquals(0x1234A55A, b.getInt(0));
        assertEquals("123456789", cString(f, 0x28));
        assertEquals("Photo", cString(f, 0x68));
        int preview = b.getInt(0x20);
        assertEquals(259, b.getShort(preview + 4));
        assertEquals(308, b.getShort(preview + 6));
        assertEquals(f.length, preview + 12 + 259 * 308 * 4);

        int[] counts = new int[10];
        int[] tables = new int[10];
        for (int s = 0; s < 10; s++) {
            counts[s] = b.getInt(0xA8 + 8 + 8 * s);
            tables[s] = b.getInt(0xA8 + 12 + 8 * s);
        }
        assertArrayEquals(new int[]{6, 0, 2, 1, 0, 0, 0, 4, 0, 0}, counts);
        for (int s = 0; s < 10; s++) {
            for (int r = 0; r < counts[s]; r++) {
                int def = tables[s] + 16 * r;
                assertEquals(r, b.getShort(def));
                assertEquals(s, f[def + 3]);
                int off = b.getInt(def + 8);
                int len = b.getInt(def + 12);
                assertTrue("section " + s + " entry " + r + " outside file", off >= 0x158 && off + len <= preview);
                if (s == 0) {
                    int ref = b.getInt(off);
                    assertTrue("dangling element " + r, (ref & 0xFFFFFF) < counts[ref >>> 24]);
                }
            }
        }

        // Pixels round-trip as BGRA; widgets read the four time digits from digit list 0
        int bgBlock = b.getInt(tables[2] + 8);
        assertEquals(bg[1000], b.getInt(bgBlock + 12 + 1000 * 4));
        int widget = b.getInt(tables[7] + 8);
        assertArrayEquals(new byte[]{0x0A, 0x11, 1, 0x15, 0, 0, 0, 0, 0, 0, 0, 3},
                Arrays.copyOfRange(f, widget, widget + 12));

        // AOD slot is present but empty, like Mi Create output
        assertEquals(2, b.getShort(0x1C));
        assertEquals(-1, b.getInt(0x100 + 4));
        for (int s = 0; s < 10; s++) assertEquals(0, b.getInt(0x100 + 8 + 8 * s));
    }

    @Test(expected = IllegalArgumentException.class)
    public void rejectsIdsTheWatchCannotStore() {
        build("12345", new int[432 * 514]);
    }
}

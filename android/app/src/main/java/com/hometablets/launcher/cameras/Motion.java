package com.hometablets.launcher.cameras;

/**
 * Tells whether something moved. The picture is cut into 32 x 18 squares, and each square's
 * brightness is compared with what it has lately been. A change of the whole picture alike
 * (a cloud, the camera adjusting itself) is taken out first.
 */
class Motion {
    static final int ACROSS = 32, DOWN = 18, SQUARES = ACROSS * DOWN;
    private static final float CHANGE = 12;   // of 255
    private static final int ENOUGH = SQUARES / 60; // squares: about 2% of the picture
    private static final int SETTLE = 8;      // looks to learn the scene before saying anything

    private final float[] usual = new float[SQUARES];
    private int looks, inARow;

    /** One look at the scene (a few times a second): true once two in a row show movement. */
    boolean moved(float[] squares) {
        if (looks == 0) System.arraycopy(squares, 0, usual, 0, SQUARES);
        float all = 0;
        for (int i = 0; i < SQUARES; i++) all += squares[i] - usual[i];
        all /= SQUARES;
        int changed = 0;
        for (int i = 0; i < SQUARES; i++) {
            float change = squares[i] - usual[i];
            if (Math.abs(change - all) > CHANGE) changed++;
            usual[i] += change * 0.15f;
        }
        if (looks < SETTLE) { looks++; return false; }
        inARow = changed >= ENOUGH ? inARow + 1 : 0;
        return inARow >= 2;
    }
}

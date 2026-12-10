#include <stdio.h>
#include <stdlib.h>

#define N 4

// queenCol[row] stores the column of the queen in that row.
int isSafe(const int queenCol[], int row, int col) {
    for (int prevRow = 0; prevRow < row; prevRow++) {
        int prevCol = queenCol[prevRow];

        if (prevCol == col || abs(prevCol - col) == row - prevRow) {
            return 0;
        }
    }

    return 1;
}

void printBoard(const int queenCol[]) {
    for (int row = 0; row < N; row++) {
        for (int col = 0; col < N; col++) {
            printf("%c ", queenCol[row] == col ? 'Q' : '.');
        }
        printf("\n");
    }
    printf("\n");
}

int solve(int queenCol[], int row) {
    if (row == N) {
        printBoard(queenCol);
        return 1;
    }

    int solutions = 0;

    for (int col = 0; col < N; col++) {
        if (isSafe(queenCol, row, col)) {
            queenCol[row] = col;
            solutions += solve(queenCol, row + 1);
        }
    }

    return solutions;
}

int main(void) {
    int queenCol[N];
    int total = solve(queenCol, 0);

    printf("Total solutions: %d\n", total);
    return 0;
}

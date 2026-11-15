export interface MatrixSlot {
  index: number;
  raw: string; // e.g. "{cyberpunk | solarpunk}"
  options: string[]; // ["cyberpunk", "solarpunk"]
}

export interface MatrixPermutation {
  index: number;
  prompt: string;
  choices: string[];
  label: string;
}

export interface MatrixParseResult {
  hasMatrix: boolean;
  slots: MatrixSlot[];
  totalCombinations: number;
  isTruncated: boolean;
  permutations: MatrixPermutation[];
}

export class PromptMatrixService {
  /**
   * Quick test whether a prompt text contains matrix syntax e.g. {a | b}
   */
  static hasMatrixSyntax(prompt: string): boolean {
    if (!prompt || typeof prompt !== 'string') return false;
    // Look for braces containing a pipe '|' or comma with alternatives
    const regex = /\{([^{}]+)\}/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(prompt)) !== null) {
      const inner = match[1];
      if (inner.includes('|')) {
        return true;
      }
    }
    return false;
  }

  /**
   * Parse prompt into matrix slots and Cartesian product permutations.
   * @param prompt Template prompt string
   * @param maxLimit Maximum permutations to prevent UI freeze (default 36)
   */
  static parse(prompt: string, maxLimit = 36): MatrixParseResult {
    if (!prompt || typeof prompt !== 'string') {
      return {
        hasMatrix: false,
        slots: [],
        totalCombinations: 1,
        isTruncated: false,
        permutations: [
          {
            index: 0,
            prompt: prompt || '',
            choices: [],
            label: '单变体',
          },
        ],
      };
    }

    const regex = /\{([^{}]+)\}/g;
    const slots: MatrixSlot[] = [];
    const segments: Array<{ isSlot: boolean; slotIndex?: number; text?: string }> = [];

    let lastIndex = 0;
    let match: RegExpExecArray | null;
    let slotCounter = 0;

    while ((match = regex.exec(prompt)) !== null) {
      const matchStart = match.index;
      const matchEnd = regex.lastIndex;
      const inner = match[1];

      // Add preceding plain text
      if (matchStart > lastIndex) {
        segments.push({
          isSlot: false,
          text: prompt.substring(lastIndex, matchStart),
        });
      }

      // Check if this brace represents a matrix options slot (using '|')
      if (inner.includes('|')) {
        const options = inner
          .split('|')
          .map((opt) => opt.trim())
          .filter((opt) => opt.length > 0);

        if (options.length > 1) {
          const currentSlotIndex = slotCounter++;
          slots.push({
            index: currentSlotIndex,
            raw: match[0],
            options,
          });
          segments.push({
            isSlot: true,
            slotIndex: currentSlotIndex,
          });
        } else {
          // If only 1 item inside, treat as normal text
          segments.push({
            isSlot: false,
            text: options[0] || '',
          });
        }
      } else {
        // No pipe, keep original text
        segments.push({
          isSlot: false,
          text: match[0],
        });
      }

      lastIndex = matchEnd;
    }

    // Add trailing text
    if (lastIndex < prompt.length) {
      segments.push({
        isSlot: false,
        text: prompt.substring(lastIndex),
      });
    }

    if (slots.length === 0) {
      return {
        hasMatrix: false,
        slots: [],
        totalCombinations: 1,
        isTruncated: false,
        permutations: [
          {
            index: 0,
            prompt,
            choices: [],
            label: '原提示词',
          },
        ],
      };
    }

    // Calculate Cartesian Product
    let totalCombinations = 1;
    for (const slot of slots) {
      totalCombinations *= slot.options.length;
    }

    const isTruncated = totalCombinations > maxLimit;

    // Generate Cartesian combinations recursively
    const combinations: string[][] = [];

    function generateCombinations(slotIdx: number, currentChoices: string[]) {
      if (combinations.length >= maxLimit) {
        return;
      }
      if (slotIdx === slots.length) {
        combinations.push([...currentChoices]);
        return;
      }
      for (const opt of slots[slotIdx].options) {
        if (combinations.length >= maxLimit) {
          break;
        }
        currentChoices.push(opt);
        generateCombinations(slotIdx + 1, currentChoices);
        currentChoices.pop();
      }
    }

    generateCombinations(0, []);

    // Reconstruct expanded prompt for each combination
    const permutations: MatrixPermutation[] = combinations.map((choices, idx) => {
      let expandedPrompt = '';
      for (const seg of segments) {
        if (seg.isSlot && seg.slotIndex !== undefined) {
          expandedPrompt += choices[seg.slotIndex] || '';
        } else {
          expandedPrompt += seg.text || '';
        }
      }

      // Clean up multiple spaces
      expandedPrompt = expandedPrompt.replace(/\s+/g, ' ').trim();

      const label = choices.join(' · ');

      return {
        index: idx,
        prompt: expandedPrompt,
        choices,
        label: label || `变体 #${idx + 1}`,
      };
    });

    return {
      hasMatrix: true,
      slots,
      totalCombinations,
      isTruncated,
      permutations,
    };
  }

  /**
   * Computes grid positions for permutation child nodes arranged to the right of parent node.
   */
  static computeLayoutPositions(
    parentPosition: { x: number; y: number },
    count: number,
    options: {
      columns?: number;
      nodeWidth?: number;
      nodeHeight?: number;
      gapX?: number;
      gapY?: number;
      startXOffset?: number;
    } = {}
  ): Array<{ x: number; y: number }> {
    const {
      columns = count <= 2 ? 1 : count <= 6 ? 2 : 3,
      nodeWidth = 420,
      nodeHeight = 490,
      gapX = 60,
      gapY = 50,
      startXOffset = 520,
    } = options;

    const startX = parentPosition.x + startXOffset;
    const startY = parentPosition.y;

    const positions: Array<{ x: number; y: number }> = [];

    for (let i = 0; i < count; i++) {
      const col = i % columns;
      const row = Math.floor(i / columns);

      const posX = startX + col * (nodeWidth + gapX);
      const posY = startY + row * (nodeHeight + gapY);

      positions.push({ x: posX, y: posY });
    }

    return positions;
  }
}

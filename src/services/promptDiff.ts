export interface PromptDiffClause {
  text: string;
  status: 'same' | 'added' | 'removed';
}

export interface PromptDiffResult {
  clausesA: PromptDiffClause[];
  clausesB: PromptDiffClause[];
  commonClauses: string[];
  addedInB: string[];
  removedFromA: string[];
  similarityPercentage: number;
}

export class PromptDiffService {
  /**
   * Split a prompt into meaningful semantic clauses (by commas, linebreaks, or semicolons)
   */
  static splitClauses(prompt: string): string[] {
    if (!prompt || typeof prompt !== 'string') return [];
    return prompt
      .split(/[,;\n]+/)
      .map((c) => c.trim())
      .filter((c) => c.length > 0);
  }

  /**
   * Compute comprehensive prompt diff between two prompts
   */
  static computeDiff(promptA: string = '', promptB: string = ''): PromptDiffResult {
    const listA = this.splitClauses(promptA);
    const listB = this.splitClauses(promptB);

    if (listA.length === 0 && listB.length === 0) {
      return {
        clausesA: [],
        clausesB: [],
        commonClauses: [],
        addedInB: [],
        removedFromA: [],
        similarityPercentage: 100,
      };
    }

    const setBNormalized = new Set(listB.map((c) => c.toLowerCase()));
    const setANormalized = new Set(listA.map((c) => c.toLowerCase()));

    const clausesA: PromptDiffClause[] = listA.map((clause) => {
      const isCommon = setBNormalized.has(clause.toLowerCase());
      return {
        text: clause,
        status: isCommon ? 'same' : 'removed',
      };
    });

    const clausesB: PromptDiffClause[] = listB.map((clause) => {
      const isCommon = setANormalized.has(clause.toLowerCase());
      return {
        text: clause,
        status: isCommon ? 'same' : 'added',
      };
    });

    const commonClauses = listA.filter((c) => setBNormalized.has(c.toLowerCase()));
    const removedFromA = listA.filter((c) => !setBNormalized.has(c.toLowerCase()));
    const addedInB = listB.filter((c) => !setANormalized.has(c.toLowerCase()));

    // Dice similarity coefficient
    const totalTerms = listA.length + listB.length;
    const similarityPercentage =
      totalTerms === 0
        ? 100
        : Math.round((2 * commonClauses.length * 100) / totalTerms);

    return {
      clausesA,
      clausesB,
      commonClauses,
      addedInB,
      removedFromA,
      similarityPercentage: Math.max(0, Math.min(100, similarityPercentage)),
    };
  }
}

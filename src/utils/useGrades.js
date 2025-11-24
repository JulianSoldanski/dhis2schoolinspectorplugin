import { useState, useCallback } from 'react'

/**
 * Custom hook for managing grades and subjects in the inspection form
 */
export function useGrades() {
    const [grades, setGrades] = useState([])

    const addGrade = useCallback(() => {
        setGrades((prev) => [
            ...prev,
            {
                id: Date.now() + Math.random(),
                levelOptionId: '',
                levelOptionCode: '',
                levelLabel: '',
                subjects: [],
            },
        ])
    }, [])

    const setGradeOption = useCallback((gradeIndex, optionId, optionMeta) => {
        setGrades((prev) =>
            prev.map((g, i) =>
                i === gradeIndex
                    ? {
                          ...g,
                          levelOptionId: optionId || '',
                          levelOptionCode: optionMeta?.code || optionId || '',
                          levelLabel:
                              optionMeta?.displayName ||
                              optionMeta?.name ||
                              optionMeta?.code ||
                              optionId ||
                              '',
                      }
                    : g
            )
        )
    }, [])

    const addSubject = useCallback((gradeIndex) => {
        setGrades((prev) =>
            prev.map((g, i) =>
                i === gradeIndex
                    ? {
                          ...g,
                          subjects: [
                              ...g.subjects,
                              {
                                  id: Date.now() + Math.random(),
                                  courseOptionId: '',
                                  courseOptionCode: '',
                                  courseLabel: '',
                                  textbooks: '',
                              },
                          ],
                      }
                    : g
            )
        )
    }, [])

    const setSubjectCourseOption = useCallback(
        ({ gradeIndex, subjectIndex, optionId, optionMeta }) => {
            setGrades((prev) =>
                prev.map((g, i) =>
                    i === gradeIndex
                        ? {
                              ...g,
                              subjects: g.subjects.map((s, j) =>
                                  j === subjectIndex
                                      ? {
                                            ...s,
                                            courseOptionId: optionId || '',
                                            courseOptionCode:
                                                optionMeta?.code ||
                                                optionId ||
                                                '',
                                            courseLabel:
                                                optionMeta?.displayName ||
                                                optionMeta?.name ||
                                                optionMeta?.code ||
                                                optionId ||
                                                '',
                                        }
                                      : s
                              ),
                          }
                        : g
                )
            )
        },
        []
    )

    const updateSubject = useCallback(
        ({ gradeIndex, subjectIndex, field, value }) => {
            setGrades((prev) =>
                prev.map((g, i) =>
                    i === gradeIndex
                        ? {
                              ...g,
                              subjects: g.subjects.map((s, j) =>
                                  j === subjectIndex
                                      ? { ...s, [field]: value }
                                      : s
                              ),
                          }
                        : g
                )
            )
        },
        []
    )

    const removeSubject = useCallback((gradeIndex, subjectIndex) => {
        setGrades((prev) =>
            prev.map((g, i) =>
                i === gradeIndex
                    ? {
                          ...g,
                          subjects: g.subjects.filter(
                              (_, j) => j !== subjectIndex
                          ),
                      }
                    : g
            )
        )
    }, [])

    const removeGrade = useCallback((gradeIndex) => {
        setGrades((prev) => prev.filter((_, i) => i !== gradeIndex))
    }, [])

    return {
        grades,
        setGrades,
        addGrade,
        setGradeOption,
        addSubject,
        setSubjectCourseOption,
        updateSubject,
        removeSubject,
        removeGrade,
    }
}

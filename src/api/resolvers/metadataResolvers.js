/**
 * Metadata resolvers for DHIS2 Tracker programs
 */

import { PROGRAM_STAGE_CONFIG } from '../constants/dataElements.js'

/**
 * Build an index of program stages and data elements for quick lookup
 */
export const buildProgramMetadataIndex = (programMetadata) => {
    if (!programMetadata) {
        return { stagesByName: {}, dataElementsByStage: {} }
    }

    const stagesByName = {}
    const dataElementsByStage = {}

    ;(programMetadata.programStages || []).forEach((stage) => {
        const key = stage.displayName?.toLowerCase()
        if (key) {
            stagesByName[key] = stage
        }

        const ded = {}
        ;(stage.programStageDataElements || []).forEach((pde) => {
            const { dataElement } = pde
            if (!dataElement) {
                return
            }
            const identifiers = [
                dataElement.id,
                dataElement.code,
                dataElement.displayName,
                dataElement.formName,
            ]
                .filter(Boolean)
                .map((val) => val.toLowerCase())

            identifiers.forEach((identifier) => {
                if (!ded[identifier]) {
                    ded[identifier] = dataElement
                }
            })
        })

        dataElementsByStage[stage.id] = ded
    })

    return { stagesByName, dataElementsByStage }
}

/**
 * Resolve a program stage ID from metadata using key, name, or UID
 */
export const resolveProgramStageId = (programMetadata, stageKeyOrName) => {
    if (!stageKeyOrName) {
        return undefined
    }
    const config =
        PROGRAM_STAGE_CONFIG[stageKeyOrName] ||
        Object.values(PROGRAM_STAGE_CONFIG).find(
            (stage) =>
                stage.name?.toLowerCase() === stageKeyOrName.toLowerCase() ||
                stage.fallbackUid === stageKeyOrName
        )

    const desiredName = config?.name || stageKeyOrName
    const desiredUid = config?.fallbackUid || stageKeyOrName

    const stages = programMetadata?.programStages || []

    const byId = stages.find((stage) => stage.id === desiredUid)
    if (byId) {
        return byId.id
    }

    const byName = stages.find(
        (stage) =>
            stage.displayName?.toLowerCase() === desiredName.toLowerCase()
    )
    if (byName) {
        return byName.id
    }

    const idx = buildProgramMetadataIndex(programMetadata)
    const byIndex = idx.stagesByName[desiredName.toLowerCase()]
    if (byIndex) {
        return byIndex.id
    }

    return desiredUid
}

/**
 * Resolve a data element ID from metadata
 */
export const resolveDataElementId = (
    programMetadata,
    stageKeyOrId,
    dataElementIdentifier
) => {
    if (!dataElementIdentifier) {
        return undefined
    }

    const stageId =
        resolveProgramStageId(programMetadata, stageKeyOrId) || stageKeyOrId
    const stages = programMetadata?.programStages || []
    const stage = stages.find((s) => s.id === stageId)
    if (!stage) {
        return undefined
    }

    const index = buildProgramMetadataIndex(programMetadata)
    const ded = index.dataElementsByStage[stage.id] || {}
    const identifier = dataElementIdentifier.toLowerCase()

    if (ded[identifier]) {
        return ded[identifier].id
    }

    // Fallback to matching id directly if identifier is already the UID
    const fallback = stage.programStageDataElements?.find(
        (pde) => pde.dataElement?.id === dataElementIdentifier
    )
    return fallback?.dataElement?.id
}

/**
 * Resolve a program stage data element object from metadata
 */
export const resolveProgramStageDataElement = (
    programMetadata,
    stageKeyOrId,
    dataElementIdentifier
) => {
    if (!dataElementIdentifier) {
        return undefined
    }

    const stageId =
        resolveProgramStageId(programMetadata, stageKeyOrId) || stageKeyOrId
    const stages = programMetadata?.programStages || []
    const stage = stages.find((s) => s.id === stageId)
    if (!stage) {
        return undefined
    }

    const index = buildProgramMetadataIndex(programMetadata)
    const ded = index.dataElementsByStage[stage.id] || {}
    const identifier = dataElementIdentifier.toLowerCase()

    if (ded[identifier]) {
        return ded[identifier]
    }

    return stage.programStageDataElements?.find(
        (pde) => pde.dataElement?.id === dataElementIdentifier
    )?.dataElement
}

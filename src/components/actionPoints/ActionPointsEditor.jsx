import {
    InputField,
    TextAreaField,
    SingleSelectField,
    SingleSelectOption,
    Checkbox,
    Button,
    NoticeBox,
    IconDelete24,
    IconAdd24,
    Tag,
} from '@dhis2/ui'
import PropTypes from 'prop-types'
import React from 'react'
import { normalizeDateValue } from '../../utils/validation.js'
import './ActionPointsEditor.css'

const EMPTY_ARRAY = []

export default function ActionPointsEditor({
    actionPoints = EMPTY_ARRAY,
    onAdd,
    onUpdate,
    onRemove,
    statusOptions = EMPTY_ARRAY,
}) {
    const previousPoints = []
    const newPoints = []

    actionPoints.forEach((ap, index) => {
        const item = { ...ap, originalIndex: index }
        if (ap.isFromPrevious) {
            previousPoints.push(item)
        } else {
            newPoints.push(item)
        }
    })

    const renderActionPoint = (ap, isPrevious) => {
        const { originalIndex } = ap
        const inputDate = normalizeDateValue(ap.dueDate)
        const key = ap.id || `${originalIndex}-${ap.description || ''}`

        return (
            <div key={key} className={`action-point-item ${isPrevious ? 'previous-item' : ''}`}>
                {isPrevious && (
                    <div className="action-point-header">
                        <Tag>From Previous Inspection</Tag>
                    </div>
                )}
                <InputField
                    label="Description"
                    value={ap.description || ''}
                    onChange={({ value: newValue }) =>
                        onUpdate(originalIndex, 'description', newValue)
                    }
                    placeholder="Describe the action to take"
                    disabled={isPrevious}
                />
                <div className="action-point-comment-field">
                    <TextAreaField
                        label="Comment"
                        value={ap.comment || ''}
                        onChange={({ value: newValue }) =>
                            onUpdate(originalIndex, 'comment', newValue)
                        }
                        placeholder="Add a follow-up comment (optional)"
                        rows={3}
                    />
                </div>
                <div className="action-point-fields-row">
                    <div className="action-point-field">
                        <label className="action-point-date-label">
                            Due Date
                        </label>
                        <input
                            type="date"
                            value={inputDate || ''}
                            onChange={(e) =>
                                onUpdate(
                                    originalIndex,
                                    'dueDate',
                                    e.target.value
                                )
                            }
                            className="action-point-date-input"
                            disabled={isPrevious}
                        />
                    </div>
                    <div className="action-point-field">
                        <SingleSelectField
                            label="Status"
                            selected={(() => {
                                // If status exists and matches an option, use it
                                if (ap.status) {
                                    const matchingOption =
                                        statusOptions.find(
                                            (opt) =>
                                                opt.value ===
                                                ap.status
                                        )
                                    if (matchingOption) {
                                        return ap.status
                                    }
                                }
                                // Otherwise use the first available option
                                return statusOptions.length > 0
                                    ? statusOptions[0].value
                                    : undefined
                            })()}
                            onChange={({ selected }) =>
                                onUpdate(originalIndex, 'status', selected)
                            }
                        >
                            {statusOptions.map((option) => (
                                <SingleSelectOption
                                    key={option.value}
                                    value={option.value}
                                    label={option.label}
                                />
                            ))}
                        </SingleSelectField>
                    </div>
                </div>
                <div className="action-point-actions">
                    {!isPrevious && (
                        <Checkbox
                            label="Confirmed with school"
                            checked={Boolean(ap.confirmed)}
                            onChange={({ checked }) =>
                                onUpdate(originalIndex, 'confirmed', checked)
                            }
                        />
                    )}
                    {!isPrevious && (
                        <Button
                            small
                            destructive
                            icon={<IconDelete24 />}
                            onClick={() => onRemove(originalIndex)}
                        >
                            Remove
                        </Button>
                    )}
                </div>
            </div>
        )
    }

    return (
        <div className="action-points-box">
            {previousPoints.length > 0 && (
                <div className="previous-action-points-section">
                    <h5 className="action-points-section-header">Previous Action Points</h5>
                    {previousPoints.map(ap => renderActionPoint(ap, true))}
                </div>
            )}

            {newPoints.length > 0 && previousPoints.length > 0 && (
                 <h5 className="action-points-section-header" style={{ marginTop: '24px' }}>New Action Points</h5>
            )}

            {newPoints.length > 0 ? (
                newPoints.map(ap => renderActionPoint(ap, false))
            ) : (
                previousPoints.length === 0 && (
                    <NoticeBox>
                        No action points added yet. Use the button below to add an
                        action point.
                    </NoticeBox>
                )
            )}

            <div className="action-points-add-button">
                <Button small icon={<IconAdd24 />} onClick={onAdd}>
                    Add Action Point
                </Button>
            </div>
        </div>
    )
}

ActionPointsEditor.propTypes = {
    onAdd: PropTypes.func.isRequired,
    onRemove: PropTypes.func.isRequired,
    onUpdate: PropTypes.func.isRequired,
    actionPoints: PropTypes.array,
    statusOptions: PropTypes.array,
}

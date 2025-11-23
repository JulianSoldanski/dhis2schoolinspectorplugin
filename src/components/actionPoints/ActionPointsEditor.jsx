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
    return (
        <div className="action-points-box">
            {actionPoints.length === 0 ? (
                <NoticeBox>
                    No action points added yet. Use the button below to add an
                    action point.
                </NoticeBox>
            ) : (
                actionPoints.map((ap, index) => {
                    const inputDate = normalizeDateValue(ap.dueDate)
                    const key = ap.id || `${index}-${ap.description || ''}`
                    return (
                        <div key={key} className="action-point-item">
                            <InputField
                                label="Description"
                                value={ap.description || ''}
                                onChange={({ value: newValue }) =>
                                    onUpdate(index, 'description', newValue)
                                }
                                placeholder="Describe the action to take"
                            />
                            <div className="action-point-comment-field">
                                <TextAreaField
                                    label="Comment"
                                    value={ap.comment || ''}
                                    onChange={({ value: newValue }) =>
                                        onUpdate(index, 'comment', newValue)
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
                                                index,
                                                'dueDate',
                                                e.target.value
                                            )
                                        }
                                        className="action-point-date-input"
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
                                            onUpdate(index, 'status', selected)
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
                                <Checkbox
                                    label="Confirmed with school"
                                    checked={Boolean(ap.confirmed)}
                                    onChange={({ checked }) =>
                                        onUpdate(index, 'confirmed', checked)
                                    }
                                />
                                <Button
                                    small
                                    destructive
                                    icon={<IconDelete24 />}
                                    onClick={() => onRemove(index)}
                                >
                                    Remove
                                </Button>
                            </div>
                        </div>
                    )
                })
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

import React from 'react'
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
import { normalizeDateValue } from '../../utils/validation.js'

export default function ActionPointsEditor({
    actionPoints = [],
    onAdd,
    onUpdate,
    onRemove,
    statusOptions = [],
}) {
    const defaultStatus = statusOptions.length > 0 ? statusOptions[0].value : 'PENDING'

    return (
        <div className="action-points-box">
            {actionPoints.length === 0 ? (
                <NoticeBox>
                    No action points added yet. Use the button below to add one.
                </NoticeBox>
            ) : (
                actionPoints.map((ap, index) => {
                    const inputDate = normalizeDateValue(ap.dueDate)
                    const key = ap.id || `${index}-${ap.description || ''}`
                    return (
                        <div
                            key={key}
                            style={{
                                border: '1px solid #e5e7eb',
                                borderRadius: 8,
                                padding: 16,
                                marginBottom: 16,
                                background: '#f9fafb',
                            }}
                        >
                            <InputField
                                label="Description"
                                value={ap.description || ''}
                                onChange={({ value: newValue }) =>
                                    onUpdate(index, 'description', newValue)
                                }
                                placeholder="Describe the action to take"
                            />
                            <div style={{ marginTop: 12 }}>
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
                            <div
                                style={{
                                    marginTop: 12,
                                    marginBottom: 12,
                                    display: 'flex',
                                    gap: '16px',
                                    alignItems: 'flex-start',
                                }}
                            >
                                <div style={{ flex: 1 }}>
                                    <label
                                        style={{
                                            display: 'block',
                                            marginBottom: '4px',
                                            fontSize: '14px',
                                            fontWeight: 500,
                                        }}
                                    >
                                        Due Date
                                    </label>
                                    <input
                                        type="date"
                                        value={inputDate || ''}
                                        onChange={(e) =>
                                            onUpdate(index, 'dueDate', e.target.value)
                                        }
                                        style={{
                                            width: '100%',
                                            padding: '8px',
                                            fontSize: '14px',
                                            border: '1px solid #ccc',
                                            borderRadius: '4px',
                                        }}
                                    />
                                </div>
                                <div style={{ flex: 1 }}>
                                    <SingleSelectField
                                        label="Status"
                                        selected={(() => {
                                            // If status exists and matches an option, use it
                                            if (ap.status) {
                                                const matchingOption = statusOptions.find(
                                                    (opt) => opt.value === ap.status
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
                            <div
                                style={{
                                    display: 'flex',
                                    justifyContent: 'flex-end',
                                    alignItems: 'center',
                                    flexWrap: 'wrap',
                                    gap: 12,
                                }}
                            >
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
            <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end' }}>
                <Button
                    small
                    icon={<IconAdd24 />}
                    onClick={onAdd}
                >
                    Add Action Point
                </Button>
            </div>
        </div>
    )
}


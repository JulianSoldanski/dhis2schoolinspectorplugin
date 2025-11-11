import PropTypes from 'prop-types'
import React from 'react'
import './Stepper.css'

/**
 * Stepper - A reusable horizontal step progress indicator
 *
 * @param {number} currentStep - The current active step (1-indexed)
 * @param {Array} steps - Array of step objects with { label: string, clickable: boolean }
 * @param {function} onStepClick - Callback when a step is clicked, receives step number
 */
export function Stepper({ currentStep, steps, onStepClick }) {
    const isStepCompleted = (stepNumber) => currentStep > stepNumber
    const isStepActive = (stepNumber) => currentStep === stepNumber
    const isStepClickable = (stepNumber, step) => {
        // Step is clickable if explicitly set or if it's already been visited
        return (
            step.clickable !== false &&
            (stepNumber <= currentStep || isStepCompleted(stepNumber))
        )
    }

    return (
        <div className="steps">
            {steps.map((step, index) => {
                const stepNumber = index + 1
                const completed = isStepCompleted(stepNumber)
                const active = isStepActive(stepNumber)
                const clickable = isStepClickable(stepNumber, step)

                return (
                    <div
                        key={stepNumber}
                        className={`step-wrapper ${
                            completed ? 'completed' : ''
                        } ${active ? 'active' : ''} ${
                            clickable ? 'clickable' : 'non-clickable'
                        }`}
                        onClick={() =>
                            clickable && onStepClick && onStepClick(stepNumber)
                        }
                    >
                        <div className="step-badge">{stepNumber}</div>
                        <div className="step-title">{step.label}</div>
                    </div>
                )
            })}
        </div>
    )
}

Stepper.propTypes = {
    currentStep: PropTypes.number.isRequired,
    steps: PropTypes.arrayOf(
        PropTypes.shape({
            label: PropTypes.string.isRequired,
            clickable: PropTypes.bool,
        })
    ).isRequired,
    onStepClick: PropTypes.func,
}

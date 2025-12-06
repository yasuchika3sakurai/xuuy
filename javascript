document.addEventListener('DOMContentLoaded', function() {
    // Canvas setup
    const canvas = document.getElementById('modelCanvas');
    const ctx = canvas.getContext('2d');
    
    // Base measurements (in cm)
    const baseMeasurements = {
        bust: 90,
        waist: 65,
        hips: 90,
        height: 165
    };
    
    // Model state
    let modelState = {
        hairStyle: 'straight',
        hairColor: '#613915',
        eyeSize: 1,
        eyeColor: '#3b5998',
        lipSize: 1,
        noseWidth: 1,
        noseLength: 1,
        earSize: 1,
        height: 165,
        bustSize: 1,
        waistSize: 1,
        hipSize: 1,
        legLength: 1
    };
    
    // Get all UI controls
    const hairStyleSelect = document.getElementById('hairStyle');
    const hairColorInput = document.getElementById('hairColor');
    const eyeSizeSlider = document.getElementById('eyeSize');
    const eyeColorInput = document.getElementById('eyeColor');
    const lipSizeSlider = document.getElementById('lipSize');
    const noseWidthSlider = document.getElementById('noseWidth');
    const noseLengthSlider = document.getElementById('noseLength');
    const earSizeSlider = document.getElementById('earSize');
    const heightSlider = document.getElementById('height');
    const bustSizeSlider = document.getElementById('bustSize');
    const waistSizeSlider = document.getElementById('waistSize');
    const hipSizeSlider = document.getElementById('hipSize');
    const legLengthSlider = document.getElementById('legLength');
    
    // Get measurement display elements
    const bustMeasurement = document.getElementById('bustMeasurement');
    const waistMeasurement = document.getElementById('waistMeasurement');
    const hipMeasurement = document.getElementById('hipMeasurement');
    const heightMeasurement = document.getElementById('heightMeasurement');
    
    // Initialize value displays
    document.querySelectorAll('input[type="range"]').forEach(slider => {
        const display = slider.nextElementSibling;
        display.textContent = slider.value;
        
        slider.addEventListener('input', function() {
            display.textContent = this.value + (this.id === 'height' ? ' cm' : '');
        });
    });
    
    // Update model based on sliders
    function updateModel() {
        modelState = {
            hairStyle: hairStyleSelect.value,
            hairColor: hairColorInput.value,
            eyeSize: parseFloat(eyeSizeSlider.value),
            eyeColor: eyeColorInput.value,
            lipSize: parseFloat(lipSizeSlider.value),
            noseWidth: parseFloat(noseWidthSlider.value),
            noseLength: parseFloat(noseLengthSlider.value),
            earSize: parseFloat(earSizeSlider.value),
            height: parseFloat(heightSlider.value),
            bustSize: parseFloat(bustSizeSlider.value),
            waistSize: parseFloat(waistSizeSlider.value),
            hipSize: parseFloat(hipSizeSlider.value),
            legLength: parseFloat(legLengthSlider.value)
        };
        
        // Update measurements display
        const currentMeasurements = {
            bust: Math.round(baseMeasurements.bust * modelState.bustSize),
            waist: Math.round(baseMeasurements.waist * modelState.waistSize),
            hips: Math.round(baseMeasurements.hips * modelState.hipSize),
            height: modelState.height
        };
        
        bustMeasurement.textContent = `${currentMeasurements.bust} cm`;
        waistMeasurement.textContent = `${currentMeasurements.waist} cm`;
        hipMeasurement.textContent = `${currentMeasurements.hips} cm`;
        heightMeasurement.textContent = `${currentMeasurements.height} cm`;
        
        // Redraw the model
        drawModel();
    }
    
    // Add event listeners to all controls
    hairStyleSelect.addEventListener('change', updateModel);
    hairColorInput.addEventListener('input', updateModel);
    eyeSizeSlider.addEventListener('input', updateModel);
    eyeColorInput.addEventListener('input', updateModel);
    lipSizeSlider.addEventListener('input', updateModel);
    noseWidthSlider.addEventListener('input', updateModel);
    noseLengthSlider.addEventListener('input', updateModel);
    earSizeSlider.addEventListener('input', updateModel);
    heightSlider.addEventListener('input', updateModel);
    bustSizeSlider.addEventListener('input', updateModel);
    waistSizeSlider.addEventListener('input', updateModel);
    hipSizeSlider.addEventListener('input', updateModel);
    leg

function knownNumber(value) {
  if (value == null || String(value).trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function todayFuelSummary(response) {
  const meta = response?.meta ?? response?.data?.meta;
  const spend = knownNumber(meta?.totalSpendInr);
  if (spend == null) return null;
  return {
    spend,
    count: knownNumber(meta.total),
    litres: knownNumber(meta.totalLitres),
  };
}

export function manualFuelPayload(form) {
  if (!form.vehicleId || !form.driverId) throw new Error('Select a truck and driver.');
  const litres = knownNumber(form.litres);
  if (litres == null || litres <= 0) throw new Error('Enter a positive volume in litres.');

  const total = knownNumber(form.amountInr);
  if (form.amountInr.trim() && (total == null || total < 0)) throw new Error('Enter a valid total cost.');
  const rate = total == null ? knownNumber(form.rate) : total / litres;
  if ((form.rate.trim() || total != null) && (rate == null || rate < 0 || !Number.isFinite(rate * litres))) {
    throw new Error('Enter a valid price per litre.');
  }
  const odometer = knownNumber(form.odometerReading);
  if (form.odometerReading.trim() && (odometer == null || odometer < 0)) {
    throw new Error('Enter a valid odometer reading.');
  }
  const refuelTime = new Date(form.refuelTime);
  if (!form.refuelTime || !Number.isFinite(refuelTime.getTime())) throw new Error('Choose a valid refill date and time.');

  const location = form.stationName.trim();
  return {
    vehicleId: form.vehicleId,
    driverId: form.driverId,
    fuelType: form.fuelType,
    fillingType: form.fillingType,
    litres,
    ...(rate != null && { rate }),
    ...(odometer != null && { odometerReading: odometer }),
    ...(location && { location }),
    refuelTime: refuelTime.toISOString(),
  };
}

import { manualFuelPayload, todayFuelSummary } from '../fleetFuel';

const details = {
  vehicleId: 'truck-1',
  driverId: 'driver-1',
  fuelType: 'DIESEL',
  fillingType: 'FULL_TANK',
  litres: '60',
  rate: '99',
  amountInr: '5800',
  odometerReading: '10200',
  stationName: '  Asansol pump  ',
  refuelTime: '2026-12-04T00:10:00+05:30',
};

test('manual fuel entries use the save endpoint fields and derive rate from the bill total', () => {
  const payload = manualFuelPayload(details);
  expect(payload).toEqual({
    vehicleId: 'truck-1',
    driverId: 'driver-1',
    fuelType: 'DIESEL',
    fillingType: 'FULL_TANK',
    litres: 60,
    rate: 5800 / 60,
    odometerReading: 10200,
    location: 'Asansol pump',
    refuelTime: '2026-12-03T18:40:00.000Z',
  });
});

test('manual fuel entries require a driver and accept a rate or an unpriced entry', () => {
  expect(() => manualFuelPayload({ ...details, driverId: '' })).toThrow('Select a truck and driver.');
  expect(manualFuelPayload({ ...details, amountInr: '' }).rate).toBe(99);
  expect(manualFuelPayload({ ...details, amountInr: '', rate: '' })).not.toHaveProperty('rate');
  expect(() => manualFuelPayload({ ...details, refuelTime: null })).toThrow('Choose a valid refill date and time.');
});

test('today uses pre-pagination spend from the daily response and preserves a real zero', () => {
  const dailyFeed = { data: [{ slip: { totalAmount: 90 } }], meta: { totalSpendInr: 8800, total: 132, totalLitres: 3000 } };
  expect(todayFuelSummary(dailyFeed)).toEqual({ spend: 8800, count: 132, litres: 3000 });
  expect(todayFuelSummary({ data: { meta: { totalSpendInr: 0, total: 0, totalLitres: 0 } } })).toEqual({
    spend: 0, count: 0, litres: 0,
  });
  expect(todayFuelSummary({ data: dailyFeed.data })).toBeNull();
});

import pandas as pd
import numpy as np
from datetime import datetime, timedelta

# Public holidays (month, day) - these are treated as 0 hours for all years
PUBLIC_HOLIDAYS = [
    (1, 26),   # Republic Day
    (3, 4),    # Holi (approximate - varies by year)
    (3, 20),   # Id ul-Fitar (approximate - varies by year)
    (5, 1),    # May Day / Labor Day
    (10, 2),   # Gandhi Jayanti
    (10, 20),  # Dusshera (approximate - varies by year)
    (11, 9),   # Diwali (approximate - varies by year)
    (12, 25),  # Christmas
]

def is_public_holiday(date):
    """Check if a date is a public holiday"""
    return (date.month, date.day) in PUBLIC_HOLIDAYS

def calculate_business_hours(start_time, end_time, work_start_hour=9, work_end_hour=17):
    """
    Calculate response time in business hours.
    - Weekday working hours (Mon-Thu 9 AM to 5 PM, Fri 9 AM to 5 PM) count as actual hours.
    - Weekday overnight (Mon-Thu 5 PM to 9 AM) counts as 1 hour.
    - Friday 5 PM to Monday 9 AM counts as 0 hours (entire weekend period).
    - Public holidays count as 0 hours.
    
    Parameters:
    -----------
    start_time : datetime
        Start timestamp (created_at)
    end_time : datetime
        End timestamp (response time)
    work_start_hour : int
        Start of working hours (default: 9 AM)
    work_end_hour : int
        End of working hours (default: 5 PM / 17:00)
    
    Returns:
    --------
    float
        Response time in hours with non-working hours, weekends, and holidays handled
    """
    if pd.isna(start_time) or pd.isna(end_time):
        return None
    
    # Ensure timezone-aware handling
    if hasattr(start_time, 'tz') and start_time.tz is not None:
        start_time = start_time.replace(tzinfo=None)
    if hasattr(end_time, 'tz') and end_time.tz is not None:
        end_time = end_time.replace(tzinfo=None)
    
    if end_time <= start_time:
        return 0.0
    
    total_hours = 0.0
    current = start_time
    
    while current < end_time:
        current_date = current.date()
        current_weekday = current.weekday()  # Monday=0, Friday=4, Saturday=5, Sunday=6
        next_day_start = datetime.combine(current_date + timedelta(days=1), datetime.min.time())
        
        # Check if current day is a public holiday - count as 0 hours
        if is_public_holiday(current_date):
            # Holiday - skip entire day (0 hours)
            if end_time <= next_day_start:
                current = end_time
            else:
                current = next_day_start
        # Check if current day is Saturday or Sunday - count as 0 hours
        elif current_weekday >= 5:
            # Weekend (Saturday=5, Sunday=6) - skip entirely (0 hours)
            if end_time <= next_day_start:
                current = end_time
            else:
                current = next_day_start
        # Friday
        elif current_weekday == 4:
            work_start = datetime.combine(current_date, datetime.min.time().replace(hour=work_start_hour))
            work_end = datetime.combine(current_date, datetime.min.time().replace(hour=work_end_hour))
            
            if current < work_start:
                # Friday before 9 AM - count as part of Thursday overnight (1 hour)
                overnight_seconds = (24 - work_end_hour + work_start_hour) * 3600  # 16 hours
                
                if end_time <= work_start:
                    total_hours += 1.0 * (end_time - current).total_seconds() / overnight_seconds
                    current = end_time
                else:
                    before_work_seconds = (work_start - current).total_seconds()
                    total_hours += 1.0 * before_work_seconds / overnight_seconds
                    current = work_start
            elif current >= work_end:
                # Friday after 5 PM - skip (0 hours, part of weekend period)
                if end_time <= next_day_start:
                    current = end_time
                else:
                    current = next_day_start
            else:
                # Friday during work hours (9 AM - 5 PM) - count actual hours
                if end_time <= work_end:
                    total_hours += (end_time - current).total_seconds() / 3600
                    current = end_time
                else:
                    total_hours += (work_end - current).total_seconds() / 3600
                    current = work_end
        # Monday
        elif current_weekday == 0:
            work_start = datetime.combine(current_date, datetime.min.time().replace(hour=work_start_hour))
            work_end = datetime.combine(current_date, datetime.min.time().replace(hour=work_end_hour))
            
            if current < work_start:
                # Monday before 9 AM - skip (0 hours, part of weekend period)
                if end_time <= work_start:
                    current = end_time
                else:
                    current = work_start
            elif current >= work_end:
                # Monday after 5 PM - count as overnight (1 hour)
                overnight_seconds = (24 - work_end_hour + work_start_hour) * 3600  # 16 hours
                
                if end_time <= next_day_start:
                    total_hours += 1.0 * (end_time - current).total_seconds() / overnight_seconds
                    current = end_time
                else:
                    after_work_seconds = (next_day_start - current).total_seconds()
                    total_hours += 1.0 * after_work_seconds / overnight_seconds
                    current = next_day_start
            else:
                # Monday during work hours (9 AM - 5 PM) - count actual hours
                if end_time <= work_end:
                    total_hours += (end_time - current).total_seconds() / 3600
                    current = end_time
                else:
                    total_hours += (work_end - current).total_seconds() / 3600
                    current = work_end
        else:
            # Tuesday, Wednesday, Thursday (weekday=1,2,3)
            work_start = datetime.combine(current_date, datetime.min.time().replace(hour=work_start_hour))
            work_end = datetime.combine(current_date, datetime.min.time().replace(hour=work_end_hour))
            
            if current < work_start:
                # Before work hours - count as part of overnight (1 hour)
                overnight_seconds = (24 - work_end_hour + work_start_hour) * 3600  # 16 hours
                
                if end_time <= work_start:
                    total_hours += 1.0 * (end_time - current).total_seconds() / overnight_seconds
                    current = end_time
                else:
                    before_work_seconds = (work_start - current).total_seconds()
                    total_hours += 1.0 * before_work_seconds / overnight_seconds
                    current = work_start
            elif current >= work_end:
                # After work hours (5 PM or later) - count as overnight (1 hour)
                overnight_seconds = (24 - work_end_hour + work_start_hour) * 3600  # 16 hours
                
                if end_time <= next_day_start:
                    total_hours += 1.0 * (end_time - current).total_seconds() / overnight_seconds
                    current = end_time
                else:
                    after_work_seconds = (next_day_start - current).total_seconds()
                    total_hours += 1.0 * after_work_seconds / overnight_seconds
                    current = next_day_start
            else:
                # During work hours (9 AM - 5 PM) - count actual hours
                if end_time <= work_end:
                    total_hours += (end_time - current).total_seconds() / 3600
                    current = end_time
                else:
                    total_hours += (work_end - current).total_seconds() / 3600
                    current = work_end
    
    return total_hours

def calculate_business_hours_vectorized(df, start_col, end_col):
    """
    Vectorized calculation of business hours for a DataFrame.
    
    Parameters:
    -----------
    df : pandas.DataFrame
        Input dataframe
    start_col : str
        Column name for start time
    end_col : str
        Column name for end time (can be a Series)
    
    Returns:
    --------
    pandas.Series
        Business hours response time
    """
    result = []
    
    if isinstance(end_col, pd.Series):
        end_times = end_col
    else:
        end_times = df[end_col]
    
    for idx, row in df.iterrows():
        start = row[start_col]
        end = end_times.loc[idx] if isinstance(end_col, pd.Series) else row[end_col]
        hours = calculate_business_hours(start, end)
        result.append(hours)
    
    return pd.Series(result, index=df.index)

def analyze_clients(df, data_type='month_wise', df_total=None):
    """
    Analyze client performance based on data type.
    
    Parameters:
    -----------
    df : pandas.DataFrame
        Input dataframe with ticket data (open tickets for live data, all tickets for other types)
    data_type : str, default='month_wise'
        Type of data analysis:
        - 'live': Analyze all live data without monthly grouping
        - 'last_month': Analyze data for last month with monthly breakdown
        - 'last_3_months': Analyze data for last 3 months with monthly breakdown
        - 'month_wise': Analyze data with monthly breakdown (deprecated, use last_3_months)
    df_total : pandas.DataFrame, optional
        For live data only: DataFrame containing all tickets (total). Used to calculate closed tickets.
    
    Returns:
    --------
    results : dict
        Month-over-month changes by client (only for month_wise types)
    client_performance : pandas.DataFrame
        Overall client performance summary
    client_monthly : pandas.DataFrame or None
        Monthly breakdown (None for live data)
    """
    results = {}

    df = df.copy()
    print(df['status'].unique())

    # Ensure required columns
    if 'client' not in df.columns:
        df['client'] = 'Not Specified'
    if 'status' not in df.columns:
        df['status'] = 'Not Specified'
    
    # Ensure updated_at is datetime
    if 'updated_at' in df.columns:
        df['updated_at'] = pd.to_datetime(df['updated_at'], utc=True, errors='coerce')
    
    df['client'] = df['client'].fillna('Not Specified')

    print(df['status'].unique())

    # Normalize status
    status_norm = df['status'].astype(str).str.strip().str.lower()
    closed_mask = status_norm.isin(['closed'])

    if data_type == 'live':
        # Live data: df contains all tickets for today
        # Count total tickets and closed tickets by filtering status
        
        # Count total tickets per client
        total_tickets = df.groupby('client').size().reset_index(name='Total_Tickets')
        
        # Count closed tickets per client (status = 'closed' or status code 5)
        closed_tickets = (
            df[closed_mask]
            .groupby('client')
            .size()
            .reset_index(name='Closed_Tickets')
        )
        
        # Merge total and closed
        client_performance = total_tickets.merge(
            closed_tickets,
            on='client',
            how='left'
        )
        
        # Fill NaN values with 0
        client_performance['Total_Tickets'] = client_performance['Total_Tickets'].fillna(0).astype(int)
        client_performance['Closed_Tickets'] = client_performance['Closed_Tickets'].fillna(0).astype(int)

        client_performance['Closed_Percentage'] = np.where(
            client_performance['Total_Tickets'] > 0,
            (client_performance['Closed_Tickets'] / client_performance['Total_Tickets']) * 100,
            0
        )

        client_performance = client_performance.sort_values('Total_Tickets', ascending=False)

        # No monthly data for live
        return results, client_performance, None

    elif data_type in ['month_wise', 'last_month', 'last_3_months']:
        # Month-wise: Group by month but no date range filtering
        # Month bucket
        df['Month'] = df['updated_at'].dt.to_period('M')

        # Monthly totals
        client_monthly = (
            df.groupby(['client', 'Month'])
            .size()
            .reset_index(name='Total_Tickets')
        )

        # Monthly closed tickets (status = closed)
        client_monthly_closed = (
            df[closed_mask]
            .groupby(['client', 'Month'])
            .size()
            .reset_index(name='Closed_Tickets')
        )

        # Merge total and closed
        client_monthly = client_monthly.merge(
            client_monthly_closed,
            on=['client', 'Month'],
            how='left'
        )

        client_monthly['Closed_Tickets'] = client_monthly['Closed_Tickets'].fillna(0).astype(int)
        client_monthly['Total_Tickets'] = client_monthly['Total_Tickets'].astype(int)
        
        # Convert Period to string for JSON serialization
        client_monthly['Month'] = client_monthly['Month'].astype(str)
        client_monthly = client_monthly.sort_values(['client', 'Month'])

        # Overall summary
        client_performance = (
            client_monthly
            .groupby('client', as_index=False)
            .agg(
                Total_Tickets=('Total_Tickets', 'sum'),
                Closed_Tickets=('Closed_Tickets', 'sum')
            )
        )

        client_performance['Closed_Percentage'] = np.where(
            client_performance['Total_Tickets'] > 0,
            (client_performance['Closed_Tickets'] / client_performance['Total_Tickets']) * 100,
            0
        )

        client_performance = client_performance.sort_values('Total_Tickets', ascending=False)

        # MoM changes
        for client, cdf in client_monthly.groupby('client'):
            cdf = cdf.copy()
            cdf['Total_Change'] = cdf['Total_Tickets'].diff()
            cdf['Closed_Change'] = cdf['Closed_Tickets'].diff()
            # Ensure Month is string for JSON serialization
            if 'Month' in cdf.columns:
                cdf['Month'] = cdf['Month'].astype(str)
            results[client] = cdf.to_dict('records')

        return results, client_performance, client_monthly
    
    else:
        raise ValueError(f"Invalid data_type: {data_type}. Must be 'live', 'last_month', 'last_3_months', or 'month_wise'")



def handle_first_response_time(df):
    """
    Compute First Response time in business hours using:
    min(fr_due_by, updated_at) - created_at
    
    Non-working hours (5 PM to 9 AM) count as 1 hour.
    Entire weekend (Saturday + Sunday) counts as 1 hour total.
    """

    print("Processing First Response time...")

    df = df.copy()

    required_cols = {'fr_due_by', 'created_at'}
    if not required_cols.issubset(df.columns):
        print("⚠️ Missing fr_due_by or created_at columns")
        df['First Response time (in hrs)'] = pd.NA
        return df

    # Ensure timezone-aware datetimes
    df['fr_due_by'] = pd.to_datetime(df['fr_due_by'], utc=True, errors='coerce')
    df['created_at'] = pd.to_datetime(df['created_at'], utc=True, errors='coerce')
    
    # Calculate First Response time using min(fr_due_by, updated_at) - created_at
    # with business hours calculation
    if 'updated_at' in df.columns:
        df['updated_at'] = pd.to_datetime(df['updated_at'], utc=True, errors='coerce')
        # Use minimum of fr_due_by and updated_at as end time
        end_times = df[['fr_due_by', 'updated_at']].min(axis=1)
        df['First Response time (in hrs)'] = calculate_business_hours_vectorized(df, 'created_at', end_times)
    else:
        # Fallback to fr_due_by if updated_at not available
        df['First Response time (in hrs)'] = calculate_business_hours_vectorized(df, 'created_at', 'fr_due_by')

    # Clean invalid values
    valid = df['First Response time (in hrs)'].dropna()
    if not valid.empty:
        median_val = valid[valid >= 0].median()
        df.loc[df['First Response time (in hrs)'] < 0, 'First Response time (in hrs)'] = median_val
        df['First Response time (in hrs)'] = df['First Response time (in hrs)'].fillna(median_val)

        print(f"Using median First Response value: {median_val:.2f} hrs")

    return df

def prepare_pod_data(df, data_type='month_wise'):
    df = df.copy()

    # Ensure datetime columns - handle timezone-aware datetimes properly
    # If already timezone-aware, preserve timezone; if naive, assume UTC
    if df['created_at'].dtype == 'object' or 'datetime' in str(df['created_at'].dtype):
        df['created_at'] = pd.to_datetime(df['created_at'], errors='coerce', utc=True)
        # If timezone-aware, convert to UTC for consistent calculation
        if df['created_at'].dt.tz is not None:
            df['created_at'] = df['created_at'].dt.tz_convert('UTC')
        else:
            df['created_at'] = df['created_at'].dt.tz_localize('UTC')
    else:
        df['created_at'] = pd.to_datetime(df['created_at'], utc=True, errors='coerce')
    
    if df['fr_due_by'].dtype == 'object' or 'datetime' in str(df['fr_due_by'].dtype):
        df['fr_due_by'] = pd.to_datetime(df['fr_due_by'], errors='coerce', utc=True)
        # If timezone-aware, convert to UTC for consistent calculation
        if df['fr_due_by'].dt.tz is not None:
            df['fr_due_by'] = df['fr_due_by'].dt.tz_convert('UTC')
        else:
            df['fr_due_by'] = df['fr_due_by'].dt.tz_localize('UTC')
    else:
        df['fr_due_by'] = pd.to_datetime(df['fr_due_by'], utc=True, errors='coerce')

    # Pod name
    df['Pod'] = df['group_name'].fillna('Unknown Pod')
    df = df [df['Pod'] != 'OMNI']
    df['Pod'] = df['Pod'].str.replace('Omni', '')

    # Month column (for month_wise, last_month, and last_3_months)
    if data_type in ['month_wise', 'last_month', 'last_3_months']:
        df['Month'] = df['updated_at'].dt.to_period('M')

    # First Response Time (hours) - Calculate as min(fr_due_by, updated_at) - created_at
    # Use whichever happened first: actual response (updated_at) or SLA deadline (fr_due_by)
    # Non-working hours (5 PM to 9 AM) count as only 1 hour
    if 'updated_at' in df.columns:
        df['updated_at'] = pd.to_datetime(df['updated_at'], utc=True, errors='coerce')
        # Use minimum of fr_due_by and updated_at as end time
        end_times = df[['fr_due_by', 'updated_at']].min(axis=1)
        # Calculate business hours response time
        df['First Response time (in hrs)'] = calculate_business_hours_vectorized(df, 'created_at', end_times)
    else:
        # Fallback to SLA window if updated_at not available
        df['First Response time (in hrs)'] = calculate_business_hours_vectorized(df, 'created_at', 'fr_due_by')

    # Clean invalid values
    df.loc[df['First Response time (in hrs)'] < 0, 'First Response time (in hrs)'] = None
    
    # Debug: Print statistics to understand why values are high
    valid_values = df['First Response time (in hrs)'].dropna()
    if not valid_values.empty:
        print(f"First Response Time Statistics (Pod Data):")
        print(f"  Count: {len(valid_values)}")
        print(f"  Min: {valid_values.min():.2f} hrs")
        print(f"  Max: {valid_values.max():.2f} hrs")
        print(f"  Mean: {valid_values.mean():.2f} hrs")
        print(f"  Median: {valid_values.median():.2f} hrs")
        print(f"  75th percentile: {valid_values.quantile(0.75):.2f} hrs")
        print(f"  95th percentile: {valid_values.quantile(0.95):.2f} hrs")
        # Check for timezone issues
        if 'updated_at' in df.columns or 'fr_due_by' in df.columns:
            sample = df[df['First Response time (in hrs)'].notna()].head(5)
            if not sample.empty:
                print(f"\nSample values (first 5):")
                for idx, row in sample.iterrows():
                    print(f"  Ticket {row.get('id', 'N/A')}: created_at={row.get('created_at')}, "
                          f"{'updated_at=' + str(row.get('updated_at')) if 'updated_at' in df.columns else 'fr_due_by=' + str(row.get('fr_due_by'))}, "
                          f"diff={row.get('First Response time (in hrs)', 0):.2f} hrs")

    return df

def analyze_pods(df, data_type='month_wise'):
    """
    Analyze Pod (Group) performance:
    - Ticket volume
    - Avg First Response Time
    - SLA violation %
    - Month-over-month trends (for month_wise types)
    
    Parameters:
    -----------
    df : pandas.DataFrame
        Input dataframe with pod data
    data_type : str, default='month_wise'
        Type of data analysis:
        - 'live': Analyze all live data without monthly grouping
        - 'last_month': Analyze data for last month with monthly breakdown
        - 'last_3_months': Analyze data for last 3 months with monthly breakdown
        - 'month_wise': Analyze data with monthly breakdown (deprecated, use last_3_months)
    """

    results = {}
    
    # Create SLA_Violated flag
    # Calculate actual response time and compare with SLA window
    if 'updated_at' in df.columns and 'created_at' in df.columns and 'fr_due_by' in df.columns:
        df['created_at'] = pd.to_datetime(df['created_at'], utc=True, errors='coerce')
        df['updated_at'] = pd.to_datetime(df['updated_at'], utc=True, errors='coerce')
        df['fr_due_by'] = pd.to_datetime(df['fr_due_by'], utc=True, errors='coerce')
        
        # Calculate actual response time and SLA window
        df['Actual_Response_Hours'] = (
            (df['updated_at'] - df['created_at'])
            .dt.total_seconds() / 3600
        )
        df['SLA_Window_Hours'] = (
            (df['fr_due_by'] - df['created_at'])
            .dt.total_seconds() / 3600
        )
        
        # Use is_escalated column to determine SLA violation
        if 'is_escalated' in df.columns:
            df['SLA_Violated'] = (df['is_escalated'] == 'sla_violated')
        else:
            # Fallback: SLA violated if actual response > SLA window OR status contains 'violated'
            df['SLA_Violated'] = (
                (df['Actual_Response_Hours'] > df['SLA_Window_Hours']) |
                (df['status'].astype(str).str.contains('violated', case=False, na=False))
            )
    else:
        # Fallback: check is_escalated column or status column
        if 'is_escalated' in df.columns:
            df['SLA_Violated'] = (df['is_escalated'] == 'sla_violated')
        else:
            df['SLA_Violated'] = df['status'].astype(str).str.contains('violated', case=False, na=False)
    
    if data_type == 'live':
        # Live data: Overall summary only
        # Calculate SLA violation using distinct ticket counts from is_escalated
        pod_performance = (
            df.groupby('Pod')
            .agg(
                Tickets_Count=('id', 'nunique'),  # Distinct ticket count
                Avg_First_Response_Time=('First Response time (in hrs)', 'mean')
            )
            .reset_index()
        )
        
        # Calculate SLA violation percentage using distinct counts
        if 'is_escalated' in df.columns:
            # Count distinct tickets with SLA violation per pod
            violated_counts = df[df['is_escalated'] == 'sla_violated'].groupby('Pod')['id'].nunique()
            # Count distinct total tickets per pod
            total_counts = df.groupby('Pod')['id'].nunique()
            # Calculate percentage
            pod_performance['SLA_Violation_Percentage'] = pod_performance['Pod'].map(
                lambda pod: (violated_counts.get(pod, 0) / total_counts.get(pod, 1) * 100) if total_counts.get(pod, 0) > 0 else 0
            )
        else:
            pod_performance['SLA_Violation_Percentage'] = 0
        
        pod_performance = pod_performance.sort_values('Tickets_Count', ascending=False)
        
        return results, pod_performance
    
    elif data_type in ['month_wise', 'last_month', 'last_3_months']:
        # Aggregate monthly pod metrics using distinct ticket counts
        pod_monthly = (
            df.groupby(['Pod', 'Month'])
            .agg(
                Tickets_Count=('id', 'nunique'),  # Distinct ticket count
                Avg_First_Response_Time=('First Response time (in hrs)', 'mean')
            )
            .reset_index()
        )
        
        # Calculate SLA violation percentage using distinct counts
        if 'is_escalated' in df.columns:
            # Count distinct tickets with SLA violation per pod and month
            violated_counts = df[df['is_escalated'] == 'sla_violated'].groupby(['Pod', 'Month'])['id'].nunique()
            # Count distinct total tickets per pod and month
            total_counts = df.groupby(['Pod', 'Month'])['id'].nunique()
            # Calculate percentage
            pod_monthly['SLA_Violation_Percentage'] = pod_monthly.apply(
                lambda row: (violated_counts.get((row['Pod'], row['Month']), 0) / 
                           total_counts.get((row['Pod'], row['Month']), 1) * 100) 
                          if total_counts.get((row['Pod'], row['Month']), 0) > 0 else 0,
                axis=1
            )
        else:
            pod_monthly['SLA_Violation_Percentage'] = 0
        
        # Convert Period to string for JSON serialization
        pod_monthly['Month'] = pod_monthly['Month'].astype(str)
        
        # Sort for MoM calculation
        pod_monthly = pod_monthly.sort_values(['Pod', 'Month'])

        # Month-over-month analysis
        for pod in pod_monthly['Pod'].unique():
            pod_df = pod_monthly[pod_monthly['Pod'] == pod].copy()

            pod_df['Tickets_Count'] = pd.to_numeric(pod_df['Tickets_Count'], errors='coerce')
            pod_df['Avg_First_Response_Time'] = pd.to_numeric(
                pod_df['Avg_First_Response_Time'], errors='coerce'
            )
            pod_df['SLA_Violation_Percentage'] = pd.to_numeric(
                pod_df['SLA_Violation_Percentage'], errors='coerce'
            )

            if len(pod_df) > 1:
                pod_df['Tickets_Change'] = pod_df['Tickets_Count'].diff()
                pod_df['Response_Time_Change'] = pod_df['Avg_First_Response_Time'].diff()
                pod_df['SLA_Violation_Change'] = pod_df['SLA_Violation_Percentage'].diff()

            results[pod] = pod_df.to_dict('records')

        return results, pod_monthly
    
    else:
        raise ValueError(f"Invalid data_type: {data_type}. Must be 'live', 'last_month', 'last_3_months', or 'month_wise'")

def closed_tickets_by_issue_owner_and_client(df, data_type='month_wise'):
    """
    Closed tickets grouped by issue_owner and client
    
    Parameters:
    -----------
    df : pandas.DataFrame
        Input dataframe with ticket data
    data_type : str, default='month_wise'
        Type of data analysis:
        - 'live': Analyze all live data without monthly grouping
        - 'last_month': Analyze data for last month with monthly breakdown
        - 'last_3_months': Analyze data for last 3 months with monthly breakdown
        - 'month_wise': Analyze data with monthly breakdown (deprecated, use last_3_months)
    """
    df = df.copy()

    # Ensure required columns exist
    if 'status' not in df.columns:
        return pd.DataFrame(columns=['issue_owner', 'client', 'Closed_Tickets'])

    if 'issue_owner' not in df.columns:
        df['issue_owner'] = 'Not Specified'

    if 'client' not in df.columns:
        df['client'] = 'Not Specified'

    # Normalize status
    status_norm = df['status'].astype(str).str.strip().str.lower()

    # Filter closed tickets
    closed_df = df[status_norm.eq('closed')].copy()

    # Fill missing values
    closed_df['issue_owner'] = closed_df['issue_owner'].fillna('Not Specified')
    closed_df['client'] = closed_df['client'].fillna('Not Specified')

    if data_type == 'live':
        # Live data: Overall summary
        result = (
            closed_df
            .groupby(['issue_owner', 'client'])
            .size()
            .reset_index(name='Closed_Tickets')
            .sort_values('Closed_Tickets', ascending=False)
        )
        return result

    elif data_type in ['month_wise', 'last_month', 'last_3_months']:
        # Month-wise: Include monthly breakdown
        if 'Month' not in closed_df.columns:
            if 'updated_at' in closed_df.columns:
                closed_df['Month'] = pd.to_datetime(closed_df['updated_at']).dt.to_period('M')
            else:
                # Fallback to overall if no date column
                result = (
                    closed_df
                    .groupby(['issue_owner', 'client'])
                    .size()
                    .reset_index(name='Closed_Tickets')
                    .sort_values('Closed_Tickets', ascending=False)
                )
                return result
        
        result = (
            closed_df
            .groupby(['issue_owner', 'client', 'Month'])
            .size()
            .reset_index(name='Closed_Tickets')
            .sort_values('Closed_Tickets', ascending=False)
        )
        # Convert Period to string
        result['Month'] = result['Month'].astype(str)
        return result
    
    else:
        raise ValueError(f"Invalid data_type: {data_type}. Must be 'live', 'last_month', 'last_3_months', or 'month_wise'")

def closed_tickets_by_issue_owner_and_client_by_client(df, data_type='month_wise'):
    """
    Closed tickets grouped by issue_owner and client,
    returned as a dict keyed by client (for accordion rendering).
    
    Parameters:
    -----------
    df : pandas.DataFrame
        Input dataframe with ticket data
    data_type : str, default='month_wise'
        Type of data analysis:
        - 'live': Analyze all live data without monthly grouping
        - 'last_month': Analyze data for last month with monthly breakdown
        - 'last_3_months': Analyze data for last 3 months with monthly breakdown
        - 'month_wise': Analyze data with monthly breakdown (deprecated, use last_3_months)
    """
    agg = closed_tickets_by_issue_owner_and_client(df, data_type)

    by_client = {}

    if agg is None or agg.empty:
        return by_client

    for client, g in agg.groupby('client'):
        by_client[str(client)] = g.to_dict('records')

    return by_client


def analyze_categories(df, data_type='month_wise'):
    """
    Analyze issue categories, sub-categories, and related fields
    
    Parameters:
    -----------
    df : pandas.DataFrame
        Input dataframe with ticket data
    data_type : str, default='month_wise'
        Type of data analysis:
        - 'live': Analyze all live data without monthly grouping
        - 'last_month': Analyze data for last month with monthly breakdown
        - 'last_3_months': Analyze data for last 3 months with monthly breakdown
        - 'month_wise': Analyze data with monthly breakdown (deprecated, use last_3_months)
    """

    df = df.copy()

    # Normalize missing values
    fill_cols = [
        'issue_category',
        'issue_sub_category',
        'issue_owner',
        'pending_on',
        'client'
    ]

    for col in fill_cols:
        if col in df.columns:
            df[col] = df[col].fillna('Not Specified')

    if data_type == 'live':
        # Live data: Overall summary without monthly grouping
        category_counts = (
            df.groupby('issue_category')
              .size()
              .reset_index(name='Count')
              .sort_values('Count', ascending=False)
        )

        subcategory_counts = (
            df.groupby(['issue_category', 'issue_sub_category'])
              .size()
              .reset_index(name='Count')
              .sort_values('Count', ascending=False)
        )

        important_fields = {
            'issue_owner': 'Issue Owner',
            'pending_on': 'Pending On',
            'client': 'Client',
            'group_name': 'Pod'
        }

        field_analysis = {}

        for col, label in important_fields.items():
            if col in df.columns:
                field_counts = (
                    df.groupby(col)
                      .size()
                      .reset_index(name='Count')
                      .sort_values('Count', ascending=False)
                )
                field_analysis[label] = field_counts

        return category_counts, subcategory_counts, field_analysis

    elif data_type in ['month_wise', 'last_month', 'last_3_months']:
        # Ensure Month column exists
        if 'Month' not in df.columns:
            df['Month'] = pd.to_datetime(df['updated_at']).dt.to_period('M')

        # Category analysis
        category_counts = (
            df.groupby(['issue_category', 'Month'])
              .size()
              .reset_index(name='Count')
              .sort_values('Count', ascending=False)
        )
        # Convert Period to string
        category_counts['Month'] = category_counts['Month'].astype(str)

        # Sub-category analysis
        subcategory_counts = (
            df.groupby(['issue_category', 'issue_sub_category', 'Month'])
              .size()
              .reset_index(name='Count')
              .sort_values('Count', ascending=False)
        )
        # Convert Period to string
        subcategory_counts['Month'] = subcategory_counts['Month'].astype(str)

        # Important field analysis
        important_fields = {
            'issue_owner': 'Issue Owner',
            'pending_on': 'Pending On',
            'client': 'Client',
            'group_name': 'Pod'
        }

        field_analysis = {}

        for col, label in important_fields.items():
            if col in df.columns:
                field_counts = (
                    df.groupby([col, 'Month'])
                      .size()
                      .reset_index(name='Count')
                      .sort_values('Count', ascending=False)
                )
                # Convert Period to string
                field_counts['Month'] = field_counts['Month'].astype(str)
                field_analysis[label] = field_counts

        return category_counts, subcategory_counts, field_analysis
    
    else:
        raise ValueError(f"Invalid data_type: {data_type}. Must be 'live', 'last_month', 'last_3_months', or 'month_wise'")


def get_category_counts(df, data_type='month_wise', top_n=10):
    """
    Get aggregated category counts for visualization (pie charts, etc.)
    Similar to fig_category_pie logic from analyze_tickets.py
    
    Parameters:
    -----------
    df : pandas.DataFrame
        Input dataframe with ticket data
    data_type : str, default='month_wise'
        Type of data analysis:
        - 'live': Analyze all live data without monthly grouping
        - 'last_month': Analyze data for last month with monthly breakdown
        - 'last_3_months': Analyze data for last 3 months with monthly breakdown
        - 'month_wise': Analyze data with monthly breakdown (deprecated, use last_3_months)
    top_n : int, default=10
        Number of top categories to return
    
    Returns:
    --------
    category_total : pandas.DataFrame
        DataFrame with columns: 'Category', 'Count'
        Sorted by count descending, limited to top_n categories
    """
    df = df.copy()
    
    # Use 'type' column for category (contains values like 'Problem', 'Feature Request', 'Bug', etc.)
    if 'type' not in df.columns:
        df['type'] = 'Not Specified'
    df['type'] = df['type'].fillna('Not Specified')
    
    if data_type == 'live':
        # Live data: Overall summary without monthly grouping
        category_total = (
            df.groupby('type')
            .size()
            .reset_index(name='Count')
            .sort_values('Count', ascending=False)
        )
    elif data_type in ['month_wise', 'last_month', 'last_3_months']:
        # For monthly data: Sum counts across all months per category
        if 'Month' not in df.columns:
            df['Month'] = pd.to_datetime(df['updated_at']).dt.to_period('M')
        
        category_counts = (
            df.groupby(['type', 'Month'])
            .size()
            .reset_index(name='Count')
        )
        
        # Sum counts per category across all months
        category_total = (
            category_counts.groupby('type')['Count']
            .sum()
            .reset_index()
            .sort_values('Count', ascending=False)
        )
    else:
        raise ValueError(f"Invalid data_type: {data_type}. Must be 'live', 'last_month', 'last_3_months', or 'month_wise'")
    
    # Rename column to 'Category' for consistency
    category_total = category_total.rename(columns={'type': 'Category'})
    
    # Return top N categories
    return category_total.head(top_n)


def analyze_issue_types(df, data_type='month_wise'):
    """
    Analyze ticket metrics by issue type (category and subcategory)
    Similar to analyze_issue_types from analyze_tickets.py
    
    Parameters:
    -----------
    df : pandas.DataFrame
        Input dataframe with ticket data
    data_type : str, default='month_wise'
        Type of data analysis:
        - 'live': Analyze all live data without monthly grouping
        - 'last_month': Analyze data for last month with monthly breakdown
        - 'last_3_months': Analyze data for last 3 months with monthly breakdown
        - 'month_wise': Analyze data with monthly breakdown (deprecated, use last_3_months)
    
    Returns:
    --------
    category_metrics : pandas.DataFrame
        Metrics grouped by Category and Month (if applicable)
        Columns: Category, Month (if applicable), Tickets_Count, Avg_First_Response_Time, SLA_Violation_Percentage
    subcategory_metrics : pandas.DataFrame
        Metrics grouped by Category, Sub Category, and Month (if applicable)
        Columns: Category, Sub Category, Month (if applicable), Tickets_Count, Avg_First_Response_Time, SLA_Violation_Percentage
    response_time_distribution : pandas.DataFrame
        Distribution of first response times in buckets
        Columns: Response_Time, Count, Percentage
    """
    df = df.copy()
    
    # Ensure required columns exist
    if 'issue_category' not in df.columns:
        df['issue_related_to'] = 'Not Specified'
    if 'issue_sub_category' not in df.columns:
        df['issue_sub_category'] = 'Not Specified'
    if 'status' not in df.columns:
        df['status'] = 'Not Specified'
    
    # Fill missing values
    df['issue_category'] = df['issue_category'].fillna('Not Specified')
    df['issue_sub_category'] = df['issue_sub_category'].fillna('Not Specified')
    
    # Ensure datetime columns
    if 'created_at' in df.columns:
        df['created_at'] = pd.to_datetime(df['created_at'], utc=True, errors='coerce')
    if 'fr_due_by' in df.columns:
        df['fr_due_by'] = pd.to_datetime(df['fr_due_by'], utc=True, errors='coerce')
    
    # Calculate First Response Time if columns exist
    # Non-working hours (5 PM to 9 AM) count as only 1 hour
    if 'created_at' in df.columns and 'fr_due_by' in df.columns:
        if 'updated_at' in df.columns:
            df['updated_at'] = pd.to_datetime(df['updated_at'], utc=True, errors='coerce')
            end_times = df[['fr_due_by', 'updated_at']].min(axis=1)
            df['First Response time (in hrs)'] = calculate_business_hours_vectorized(df, 'created_at', end_times)
        else:
            df['First Response time (in hrs)'] = calculate_business_hours_vectorized(df, 'created_at', 'fr_due_by')
    else:
        df['First Response time (in hrs)'] = None
    
    # Create SLA_Violated flag using is_escalated column
    if 'is_escalated' in df.columns:
        df['SLA_Violated'] = (df['is_escalated'] == 'sla_violated')
    else:
        # Fallback: check status column
        df['SLA_Violated'] = df['status'].astype(str).str.contains('violated', case=False, na=False)
    
    if data_type == 'live':
        # Live data: Overall summary without monthly grouping
        try:
            # Calculate using distinct ticket counts
            category_metrics = (
                df.groupby('issue_category')
                .agg({
                    'id': 'nunique',  # Distinct ticket count
                    'First Response time (in hrs)': 'mean'
                })
                .reset_index()
            )
            category_metrics.columns = ['Category', 'Tickets_Count', 'Avg_First_Response_Time']
            
            # Calculate SLA violation percentage using distinct counts
            if 'is_escalated' in df.columns:
                violated_counts = df[df['is_escalated'] == 'sla_violated'].groupby('issue_category')['id'].nunique()
                total_counts = df.groupby('issue_category')['id'].nunique()
                category_metrics['SLA_Violation_Percentage'] = category_metrics['Category'].map(
                    lambda cat: (violated_counts.get(cat, 0) / total_counts.get(cat, 1) * 100) 
                              if total_counts.get(cat, 0) > 0 else 0
                )
            else:
                category_metrics['SLA_Violation_Percentage'] = 0
            
            # Ensure numeric values
            category_metrics['Avg_First_Response_Time'] = pd.to_numeric(category_metrics['Avg_First_Response_Time'], errors='coerce')
            category_metrics['SLA_Violation_Percentage'] = pd.to_numeric(category_metrics['SLA_Violation_Percentage'], errors='coerce')
        except Exception as e:
            print(f"Error in category metrics: {e}")
            category_metrics = pd.DataFrame({
                'Category': ['No Data'],
                'Tickets_Count': [0],
                'Avg_First_Response_Time': [0],
                'SLA_Violation_Percentage': [0]
            })
        
        try:
            # Calculate using distinct ticket counts
            subcategory_metrics = (
                df.groupby(['issue_category', 'issue_sub_category'])
                .agg({
                    'id': 'nunique',  # Distinct ticket count
                    'First Response time (in hrs)': 'mean'
                })
                .reset_index()
            )
            subcategory_metrics.columns = ['Category', 'Sub Category', 'Tickets_Count', 'Avg_First_Response_Time']
            
            # Calculate SLA violation percentage using distinct counts
            if 'is_escalated' in df.columns:
                violated_counts = df[df['is_escalated'] == 'sla_violated'].groupby(['issue_category', 'issue_sub_category'])['id'].nunique()
                total_counts = df.groupby(['issue_category', 'issue_sub_category'])['id'].nunique()
                subcategory_metrics['SLA_Violation_Percentage'] = subcategory_metrics.apply(
                    lambda row: (violated_counts.get((row['Category'], row['Sub Category']), 0) / 
                               total_counts.get((row['Category'], row['Sub Category']), 1) * 100) 
                              if total_counts.get((row['Category'], row['Sub Category']), 0) > 0 else 0,
                    axis=1
                )
            else:
                subcategory_metrics['SLA_Violation_Percentage'] = 0
            
            # Ensure numeric values
            subcategory_metrics['Avg_First_Response_Time'] = pd.to_numeric(subcategory_metrics['Avg_First_Response_Time'], errors='coerce')
            subcategory_metrics['SLA_Violation_Percentage'] = pd.to_numeric(subcategory_metrics['SLA_Violation_Percentage'], errors='coerce')
        except Exception as e:
            print(f"Error in subcategory metrics: {e}")
            subcategory_metrics = pd.DataFrame({
                'Category': ['No Data'],
                'Sub Category': ['No Data'],
                'Tickets_Count': [0],
                'Avg_First_Response_Time': [0],
                'SLA_Violation_Percentage': [0]
            })
    
    elif data_type in ['month_wise', 'last_month', 'last_3_months']:
        # Ensure Month column exists
        if 'Month' not in df.columns:
            if 'updated_at' in df.columns:
                df['Month'] = pd.to_datetime(df['updated_at']).dt.to_period('M')
            else:
                df['Month'] = 'N/A'
        
        try:
            # Calculate using distinct ticket counts
            category_metrics = (
                df.groupby(['issue_category', 'Month'])
                .agg({
                    'id': 'nunique',  # Distinct ticket count
                    'First Response time (in hrs)': 'mean'
                })
                .reset_index()
            )
            category_metrics.columns = ['Category', 'Month', 'Tickets_Count', 'Avg_First_Response_Time']
            
            # Calculate SLA violation percentage using distinct counts
            if 'is_escalated' in df.columns:
                violated_counts = df[df['is_escalated'] == 'sla_violated'].groupby(['issue_category', 'Month'])['id'].nunique()
                total_counts = df.groupby(['issue_category', 'Month'])['id'].nunique()
                category_metrics['SLA_Violation_Percentage'] = category_metrics.apply(
                    lambda row: (violated_counts.get((row['Category'], row['Month']), 0) / 
                               total_counts.get((row['Category'], row['Month']), 1) * 100) 
                              if total_counts.get((row['Category'], row['Month']), 0) > 0 else 0,
                    axis=1
                )
            else:
                category_metrics['SLA_Violation_Percentage'] = 0
            
            # Convert Period to string for JSON serialization
            category_metrics['Month'] = category_metrics['Month'].astype(str)
            
            # Ensure numeric values
            category_metrics['Avg_First_Response_Time'] = pd.to_numeric(category_metrics['Avg_First_Response_Time'], errors='coerce')
            category_metrics['SLA_Violation_Percentage'] = pd.to_numeric(category_metrics['SLA_Violation_Percentage'], errors='coerce')
        except Exception as e:
            print(f"Error in category metrics: {e}")
            category_metrics = pd.DataFrame({
                'Category': ['No Data'],
                'Month': ['N/A'],
                'Tickets_Count': [0],
                'Avg_First_Response_Time': [0],
                'SLA_Violation_Percentage': [0]
            })
        
        try:
            # Calculate using distinct ticket counts
            subcategory_metrics = (
                df.groupby(['issue_category', 'issue_sub_category', 'Month'])
                .agg({
                    'id': 'nunique',  # Distinct ticket count
                    'First Response time (in hrs)': 'mean'
                })
                .reset_index()
            )
            subcategory_metrics.columns = ['Category', 'Sub Category', 'Month', 'Tickets_Count', 'Avg_First_Response_Time']
            
            # Calculate SLA violation percentage using distinct counts
            if 'is_escalated' in df.columns:
                violated_counts = df[df['is_escalated'] == 'sla_violated'].groupby(['issue_category', 'issue_sub_category', 'Month'])['id'].nunique()
                total_counts = df.groupby(['issue_category', 'issue_sub_category', 'Month'])['id'].nunique()
                subcategory_metrics['SLA_Violation_Percentage'] = subcategory_metrics.apply(
                    lambda row: (violated_counts.get((row['Category'], row['Sub Category'], row['Month']), 0) / 
                               total_counts.get((row['Category'], row['Sub Category'], row['Month']), 1) * 100) 
                              if total_counts.get((row['Category'], row['Sub Category'], row['Month']), 0) > 0 else 0,
                    axis=1
                )
            else:
                subcategory_metrics['SLA_Violation_Percentage'] = 0
            
            # Convert Period to string for JSON serialization
            subcategory_metrics['Month'] = subcategory_metrics['Month'].astype(str)
            
            # Ensure numeric values
            subcategory_metrics['Avg_First_Response_Time'] = pd.to_numeric(subcategory_metrics['Avg_First_Response_Time'], errors='coerce')
            subcategory_metrics['SLA_Violation_Percentage'] = pd.to_numeric(subcategory_metrics['SLA_Violation_Percentage'], errors='coerce')
        except Exception as e:
            print(f"Error in subcategory metrics: {e}")
            subcategory_metrics = pd.DataFrame({
                'Category': ['No Data'],
                'Sub Category': ['No Data'],
                'Month': ['N/A'],
                'Tickets_Count': [0],
                'Avg_First_Response_Time': [0],
                'SLA_Violation_Percentage': [0]
            })
    else:
        raise ValueError(f"Invalid data_type: {data_type}. Must be 'live', 'last_month', 'last_3_months', or 'month_wise'")
    
    # Create first response time distribution
    response_time_distribution = pd.DataFrame()
    if 'First Response time (in hrs)' in df.columns and df['First Response time (in hrs)'].notna().any():
        # Categorize first response times into buckets
        bins = [0, 1, 2, 4, 8, 24, float('inf')]
        labels = ['<1 hour', '1-2 hours', '2-4 hours', '4-8 hours', '8-24 hours', '>24 hours']
        
        df['Response_Time_Category'] = pd.cut(
            df['First Response time (in hrs)'], 
            bins=bins, 
            labels=labels,
            include_lowest=True
        )
        
        response_time_distribution = df['Response_Time_Category'].value_counts().reset_index()
        response_time_distribution.columns = ['Response_Time', 'Count']
        
        # Calculate percentage
        total = response_time_distribution['Count'].sum()
        if total > 0:
            response_time_distribution['Percentage'] = (response_time_distribution['Count'] / total * 100).round(1)
        else:
            response_time_distribution['Percentage'] = 0
        
        # Sort by the time category order
        response_time_distribution['Response_Time'] = pd.Categorical(
            response_time_distribution['Response_Time'], 
            categories=labels,
            ordered=True
        )
        response_time_distribution = response_time_distribution.sort_values('Response_Time')
        
        # Convert to string for JSON serialization
        response_time_distribution['Response_Time'] = response_time_distribution['Response_Time'].astype(str)
    else:
        # Return empty distribution if no data
        response_time_distribution = pd.DataFrame({
            'Response_Time': labels if 'labels' in locals() else ['<1 hour', '1-2 hours', '2-4 hours', '4-8 hours', '8-24 hours', '>24 hours'],
            'Count': [0] * 6,
            'Percentage': [0.0] * 6
        })
    
    return category_metrics, subcategory_metrics, response_time_distribution


def analyze_issue_related_to(df, data_type='month_wise'):
    """
    Analyze ticket metrics by issue_category (e.g., Picklist release, Picklist configuration, etc.)
    
    Parameters:
    -----------
    df : pandas.DataFrame
        Input dataframe with ticket data
    data_type : str, default='month_wise'
        Type of data analysis:
        - 'live': Analyze all live data without monthly grouping
        - 'last_month': Analyze data for last month with monthly breakdown
        - 'last_3_months': Analyze data for last 3 months with monthly breakdown
        - 'month_wise': Analyze data with monthly breakdown (deprecated, use last_3_months)
    
    Returns:
    --------
    issue_related_metrics : pandas.DataFrame
        Metrics grouped by issue_category and Month (if applicable)
        Columns: issue_category, Month (if applicable), Tickets_Count, Avg_First_Response_Time, SLA_Violation_Percentage
    """
    df = df.copy()
    
    # Ensure required columns exist
    if 'issue_category' not in df.columns:
        df['issue_category'] = 'Not Specified'
    if 'status' not in df.columns:
        df['status'] = 'Not Specified'  
    
    # Fill missing values
    df['issue_category'] = df['issue_category'].fillna('Not Specified')
    
    # Ensure datetime columns
    if 'created_at' in df.columns:
        df['created_at'] = pd.to_datetime(df['created_at'], utc=True, errors='coerce')
    if 'fr_due_by' in df.columns:
        df['fr_due_by'] = pd.to_datetime(df['fr_due_by'], utc=True, errors='coerce')
    
    # Calculate First Response Time if columns exist
    # Non-working hours (5 PM to 9 AM) count as only 1 hour
    if 'created_at' in df.columns and 'fr_due_by' in df.columns:
        if 'updated_at' in df.columns:
            df['updated_at'] = pd.to_datetime(df['updated_at'], utc=True, errors='coerce')
            # Use minimum of fr_due_by and updated_at as end time
            end_times = df[['fr_due_by', 'updated_at']].min(axis=1)
            df['First Response time (in hrs)'] = calculate_business_hours_vectorized(df, 'created_at', end_times)
        else:
            # Fallback to SLA window if updated_at not available
            df['First Response time (in hrs)'] = calculate_business_hours_vectorized(df, 'created_at', 'fr_due_by')
    else:
        df['First Response time (in hrs)'] = None
    
    # Create SLA_Violated flag using is_escalated column
    if 'is_escalated' in df.columns:
        df['SLA_Violated'] = (df['is_escalated'] == 'sla_violated')
    else:
        # Fallback: check status column
        df['SLA_Violated'] = df['status'].astype(str).str.contains('violated', case=False, na=False)
    
    if data_type == 'live':
        # Live data: Overall summary without monthly grouping
        try:
            # Calculate using distinct ticket counts
            issue_related_metrics = (
                df.groupby('issue_category')
                .agg({
                    'id': 'nunique',  # Distinct ticket count
                    'First Response time (in hrs)': 'mean'
                })
                .reset_index()
            )
            issue_related_metrics.columns = ['issue_category', 'Tickets_Count', 'Avg_First_Response_Time']
            
            # Calculate SLA violation percentage using distinct counts
            if 'is_escalated' in df.columns:
                violated_counts = df[df['is_escalated'] == 'sla_violated'].groupby('issue_category')['id'].nunique()
                total_counts = df.groupby('issue_category')['id'].nunique()
                issue_related_metrics['SLA_Violation_Percentage'] = issue_related_metrics['issue_category'].map(
                    lambda cat: (violated_counts.get(cat, 0) / total_counts.get(cat, 1) * 100) 
                              if total_counts.get(cat, 0) > 0 else 0
                )
            else:
                issue_related_metrics['SLA_Violation_Percentage'] = 0
            
            # Ensure numeric values
            issue_related_metrics['Avg_First_Response_Time'] = pd.to_numeric(issue_related_metrics['Avg_First_Response_Time'], errors='coerce')
            issue_related_metrics['SLA_Violation_Percentage'] = pd.to_numeric(issue_related_metrics['SLA_Violation_Percentage'], errors='coerce')
            
            # Sort by ticket count descending
            issue_related_metrics = issue_related_metrics.sort_values('Tickets_Count', ascending=False)
        except Exception as e:
            print(f"Error in issue_category metrics: {e}")
            issue_related_metrics = pd.DataFrame({
                'issue_category': ['No Data'],
                'Tickets_Count': [0],
                'Avg_First_Response_Time': [0],
                'SLA_Violation_Percentage': [0]
            })
    
    elif data_type in ['month_wise', 'last_month', 'last_3_months']:
        # Ensure Month column exists
        if 'Month' not in df.columns:
            if 'updated_at' in df.columns:
                df['Month'] = pd.to_datetime(df['updated_at']).dt.to_period('M')
            else:
                df['Month'] = 'N/A'
        
        try:
            # Calculate using distinct ticket counts
            issue_related_metrics = (
                df.groupby(['issue_category', 'Month'])
                .agg({
                    'id': 'nunique',  # Distinct ticket count
                    'First Response time (in hrs)': 'mean'
                })
                .reset_index()
            )
            issue_related_metrics.columns = ['issue_category', 'Month', 'Tickets_Count', 'Avg_First_Response_Time']
            
            # Calculate SLA violation percentage using distinct counts
            if 'is_escalated' in df.columns:
                violated_counts = df[df['is_escalated'] == 'sla_violated'].groupby(['issue_category', 'Month'])['id'].nunique()
                total_counts = df.groupby(['issue_category', 'Month'])['id'].nunique()
                issue_related_metrics['SLA_Violation_Percentage'] = issue_related_metrics.apply(
                    lambda row: (violated_counts.get((row['issue_category'], row['Month']), 0) / 
                               total_counts.get((row['issue_category'], row['Month']), 1) * 100) 
                              if total_counts.get((row['issue_category'], row['Month']), 0) > 0 else 0,
                    axis=1
                )
            else:
                issue_related_metrics['SLA_Violation_Percentage'] = 0
            
            # Convert Period to string for JSON serialization
            issue_related_metrics['Month'] = issue_related_metrics['Month'].astype(str)
            
            # Ensure numeric values
            issue_related_metrics['Avg_First_Response_Time'] = pd.to_numeric(issue_related_metrics['Avg_First_Response_Time'], errors='coerce')
            issue_related_metrics['SLA_Violation_Percentage'] = pd.to_numeric(issue_related_metrics['SLA_Violation_Percentage'], errors='coerce')
            
            # Sort by issue_category and Month
            issue_related_metrics = issue_related_metrics.sort_values(['issue_category', 'Month'])
        except Exception as e:
            print(f"Error in issue_category metrics: {e}")
            issue_related_metrics = pd.DataFrame({
                'issue_category': ['No Data'],
                'Month': ['N/A'],
                'Tickets_Count': [0],
                'Avg_First_Response_Time': [0],
                'SLA_Violation_Percentage': [0]
            })
    else:
        raise ValueError(f"Invalid data_type: {data_type}. Must be 'live', 'last_month', 'last_3_months', or 'month_wise'")
    
    return issue_related_metrics


def generate_summary(df, data_type='month_wise'):
    """
    Generate summary statistics for tickets
    
    Parameters:
    -----------
    df : pandas.DataFrame
        Input dataframe with ticket data
    data_type : str, default='month_wise'
        Type of data analysis:
        - 'live': Analyze all live data without monthly grouping
        - 'last_month': Analyze data for last month with monthly breakdown
        - 'last_3_months': Analyze data for last 3 months with monthly breakdown
        - 'month_wise': Analyze data with monthly breakdown (deprecated, use last_3_months)
    """
    df = df.copy()

    # -------------------------------
    # Datetime - handle timezone-aware datetimes properly
    # -------------------------------
    # Convert to datetime and ensure UTC for consistent calculation
    df['created_at'] = pd.to_datetime(df['created_at'], errors='coerce', utc=True)
    if df['created_at'].dt.tz is not None:
        df['created_at'] = df['created_at'].dt.tz_convert('UTC')
    elif df['created_at'].notna().any() and df['created_at'].dropna().iloc[0].tz is None:
        df['created_at'] = df['created_at'].dt.tz_localize('UTC')
    
    df['fr_due_by'] = pd.to_datetime(df['fr_due_by'], errors='coerce', utc=True)
    if df['fr_due_by'].dt.tz is not None:
        df['fr_due_by'] = df['fr_due_by'].dt.tz_convert('UTC')
    elif df['fr_due_by'].notna().any() and df['fr_due_by'].dropna().iloc[0].tz is None:
        df['fr_due_by'] = df['fr_due_by'].dt.tz_localize('UTC')
    
    # Ensure updated_at is datetime
    if 'updated_at' in df.columns:
        df['updated_at'] = pd.to_datetime(df['updated_at'], utc=True, errors='coerce')

    # -------------------------------
    # First Response Time (hrs) - Calculate as min(fr_due_by, updated_at) - created_at
    # Non-working hours (5 PM to 9 AM) count as only 1 hour
    # -------------------------------
    if 'updated_at' in df.columns:
        # Use minimum of fr_due_by and updated_at as end time
        end_times = df[['fr_due_by', 'updated_at']].min(axis=1)
        df['First_Response_Hours'] = calculate_business_hours_vectorized(df, 'created_at', end_times)
    else:
        # Fallback to SLA window if updated_at not available
        df['First_Response_Hours'] = calculate_business_hours_vectorized(df, 'created_at', 'fr_due_by')

    # Clean invalid values
    df.loc[df['First_Response_Hours'] < 0, 'First_Response_Hours'] = None
    
    # Debug: Print statistics to understand why values are high
    valid_values = df['First_Response_Hours'].dropna()
    if not valid_values.empty:
        print(f"First Response Time Statistics (Summary):")
        print(f"  Count: {len(valid_values)}")
        print(f"  Min: {valid_values.min():.2f} hrs")
        print(f"  Max: {valid_values.max():.2f} hrs")
        print(f"  Mean: {valid_values.mean():.2f} hrs")
        print(f"  Median: {valid_values.median():.2f} hrs")
        print(f"  75th percentile: {valid_values.quantile(0.75):.2f} hrs")
        print(f"  95th percentile: {valid_values.quantile(0.95):.2f} hrs")
        # Check sample values
        sample = df[df['First_Response_Hours'].notna()].head(3)
        if not sample.empty:
            print(f"\nSample calculations (first 3):")
            for idx, row in sample.iterrows():
                created = row.get('created_at')
                updated = row.get('updated_at') if 'updated_at' in df.columns else None
                fr_due = row.get('fr_due_by')
                response_time = row.get('First_Response_Hours', 0)
                print(f"  Ticket {row.get('id', 'N/A')}:")
                print(f"    created_at: {created}")
                if updated is not None:
                    print(f"    updated_at: {updated}")
                print(f"    fr_due_by: {fr_due}")
                print(f"    Response time: {response_time:.2f} hrs")

    
    # Calculate actual first response time if we have the data
    # Check if we have actual response time data (from Freshdesk API or CSV)
    # For now, we'll use the status column approach, but also check if actual response exceeded SLA
    if 'updated_at' in df.columns:
        # Calculate time from creation to first update (approximation of first response)
        df['Actual_Response_Hours'] = (
            (df['updated_at'] - df['created_at'])
            .dt.total_seconds() / 3600
        )
        # Use is_escalated column to determine SLA violation
        if 'is_escalated' in df.columns:
            df['SLA_Violated'] = (df['is_escalated'] == 'sla_violated')
        else:
            # Fallback: SLA violated if actual response time > SLA window OR status contains 'violated'
            df['SLA_Violated'] = (
                (df['is_escalated'] == 'sla_violated')
            )
    else:
        # Fallback: check is_escalated column or status column
        if 'is_escalated' in df.columns:
            df['SLA_Violated'] = (df['is_escalated'] == 'sla_violated')
        else:
            df['SLA_Violated'] = (df['is_escalated'] == 'sla_violated')

    # -------------------------------
    # Agent Performance (same for both modes)
    # -------------------------------
    # Calculate agent performance using distinct ticket counts
    agent_performance = (
        df.groupby('responder_id')
        .agg(
            Total_Tickets=('id', 'nunique'),  # Distinct ticket count
            Avg_First_Response_Time=('First_Response_Hours', 'mean')
        )
        .reset_index()
        .rename(columns={'responder_id': 'Agent'})
    )
    
    # Calculate SLA violation percentage using distinct counts
    if 'is_escalated' in df.columns:
        violated_counts = df[df['is_escalated'] == 'sla_violated'].groupby('responder_id')['id'].nunique()
        total_counts = df.groupby('responder_id')['id'].nunique()
        agent_performance['SLA_Violation_Percentage'] = agent_performance['Agent'].map(
            lambda agent: (violated_counts.get(agent, 0) / total_counts.get(agent, 1) * 100) 
                        if total_counts.get(agent, 0) > 0 else 0
        )
    else:
        agent_performance['SLA_Violation_Percentage'] = 0
    
    agent_performance = agent_performance.sort_values('Total_Tickets', ascending=False)

    if data_type == 'live':
        # Live data: Overall summary only (no monthly breakdown)
        # Calculate SLA violation using distinct ticket counts
        total_distinct_tickets = df['id'].nunique()
        if 'is_escalated' in df.columns:
            violated_distinct_tickets = df[df['is_escalated'] == 'sla_violated']['id'].nunique()
            sla_percentage = (violated_distinct_tickets / total_distinct_tickets * 100) if total_distinct_tickets > 0 else 0
        else:
            sla_percentage = 0
        
        overall_summary = pd.DataFrame({
            'Total_Tickets': [total_distinct_tickets],
            'Avg_First_Response_Time': [df['First_Response_Hours'].mean()],
            'SLA_Violation_Percentage': [sla_percentage]
        })
        
        return overall_summary, agent_performance

    elif data_type in ['month_wise', 'last_month', 'last_3_months']:
        # Month-wise: Monthly breakdown
        # Month bucket
        df['Month'] = df['updated_at'].dt.to_period('M')
        
        # Calculate monthly summary using distinct ticket counts
        monthly_summary = (
            df.groupby('Month')
            .agg(
                Total_Tickets=('id', 'nunique'),  # Distinct ticket count
                Avg_First_Response_Time=('First_Response_Hours', 'mean')
            )
            .reset_index()
        )
        
        # Calculate SLA violation percentage using distinct counts
        if 'is_escalated' in df.columns:
            violated_counts = df[df['is_escalated'] == 'sla_violated'].groupby('Month')['id'].nunique()
            total_counts = df.groupby('Month')['id'].nunique()
            monthly_summary['SLA_Violation_Percentage'] = monthly_summary['Month'].map(
                lambda month: (violated_counts.get(month, 0) / total_counts.get(month, 1) * 100) 
                            if total_counts.get(month, 0) > 0 else 0
            )
        else:
            monthly_summary['SLA_Violation_Percentage'] = 0
        
        # Convert Period to string for JSON serialization
        monthly_summary['Month'] = monthly_summary['Month'].astype(str)
        monthly_summary = monthly_summary.sort_values('Month')

        # Month-over-month changes
        monthly_summary['Ticket_Change'] = monthly_summary['Total_Tickets'].diff()
        monthly_summary['Response_Time_Change'] = monthly_summary['Avg_First_Response_Time'].diff()
        monthly_summary['SLA_Change'] = monthly_summary['SLA_Violation_Percentage'].diff()

        return monthly_summary, agent_performance
    
    else:
        raise ValueError(f"Invalid data_type: {data_type}. Must be 'live', 'last_month', 'last_3_months', or 'month_wise'")
